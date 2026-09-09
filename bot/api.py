"""
FastAPI Server, OCI Remote Administration & WebSocket Telemetry Bridge for PokeBot.
Secures administrative endpoints via X-API-Key header authentication,
provides container health & memory telemetry, dynamic target rule CRUD,
purchase audit logs, and real-time WebSocket feeds.
"""

import asyncio
import json
import os
import platform
import resource
import time
from datetime import datetime
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, status, Query, Security, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field, model_validator
from loguru import logger

from config import settings
from db import db_manager, WatchlistItem, PurchaseLog, EventLog
from pricing import pricing_service


# --- Authentication Dependency ---

API_KEY_NAME = "X-API-Key"
api_key_header = APIKeyHeader(name=API_KEY_NAME, auto_error=False)


def get_expected_api_key() -> str:
    """Reads configured secret API key from environment variable or settings."""
    return os.getenv("BOT_API_KEY", getattr(settings, "BOT_API_KEY", "pokebot_secret_key_change_me")).strip()


async def verify_api_key(api_key: Optional[str] = Security(api_key_header)):
    """
    Enforces X-API-Key validation for administrative endpoints.
    Returns 401 Unauthorized if missing or invalid.
    """
    expected = get_expected_api_key()
    if not api_key or api_key.strip() != expected:
        logger.warning(f"Unauthorized API request attempt. Invalid or missing {API_KEY_NAME}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key authentication header. Verify BOT_API_KEY.",
            headers={"WWW-Authenticate": "ApiKey"},
        )
    return api_key


async def optional_api_key(api_key: Optional[str] = Security(api_key_header)):
    """Permissive check for public health endpoints that can display extra info if authed."""
    expected = get_expected_api_key()
    return bool(api_key and api_key.strip() == expected)


# --- Pydantic Request & Response Models ---

class TargetCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Card search name")
    set: Optional[str] = Field(None, max_length=255, description="Set name")
    setName: Optional[str] = Field(None, max_length=255, description="Set name alias")
    condition: Optional[str] = Field(default="NM", max_length=255, description="Condition keyword")
    conditionKeywords: Optional[List[str]] = Field(default_factory=list)
    excludedKeywords: Optional[List[str]] = Field(default_factory=list)
    max_price: Optional[float] = Field(None, gt=0, description="Max allowed price")
    maxPrice: Optional[float] = Field(None, gt=0, description="Max allowed price alias")
    minSellerFeedbackPercent: float = Field(default=98.0, ge=0, le=100)
    minSellerFeedbackCount: int = Field(default=25, ge=0)
    minMarketDiscountPercent: float = Field(default=15.0, ge=0, le=100)
    enabled: bool = Field(default=True)

    @model_validator(mode="after")
    def resolve_aliases(self):
        if self.max_price is None and self.maxPrice is not None:
            self.max_price = self.maxPrice
        elif self.maxPrice is None and self.max_price is not None:
            self.maxPrice = self.max_price
        if self.max_price is None:
            raise ValueError("max_price or maxPrice is required and must be greater than 0")

        if not self.set and self.setName:
            self.set = self.setName
        elif not self.setName and self.set:
            self.setName = self.set
        return self


class TargetUpdateRequest(BaseModel):
    name: Optional[str] = None
    set: Optional[str] = None
    setName: Optional[str] = None
    condition: Optional[str] = None
    conditionKeywords: Optional[List[str]] = None
    excludedKeywords: Optional[List[str]] = None
    max_price: Optional[float] = None
    maxPrice: Optional[float] = None
    minSellerFeedbackPercent: Optional[float] = None
    minSellerFeedbackCount: Optional[int] = None
    minMarketDiscountPercent: Optional[float] = None
    enabled: Optional[bool] = None


class SettingsUpdateRequest(BaseModel):
    enableAutoBuy: Optional[bool] = None
    buyDryRun: Optional[bool] = None
    maxDailyPurchases: Optional[int] = None
    totalBudgetCapUsd: Optional[float] = None
    cooldownSeconds: Optional[int] = None
    searchQuery: Optional[str] = None


class PricingCheckRequest(BaseModel):
    title: str
    price: float
    shipping: Optional[float] = 0.0
    setName: Optional[str] = None
    minDiscountPercent: Optional[float] = 15.0


# --- WebSocket Connection Manager ---

class WebSocketFeedManager:
    """Manages active WebSocket connections and broadcasts telemetry events."""

    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        async with self._lock:
            self.active_connections.append(websocket)
        logger.info(f"WebSocket client connected. Total clients: {len(self.active_connections)}")

    async def disconnect(self, websocket: WebSocket):
        async with self._lock:
            if websocket in self.active_connections:
                self.active_connections.remove(websocket)
        logger.info(f"WebSocket client disconnected. Total clients: {len(self.active_connections)}")

    async def broadcast(self, message: Dict[str, Any]):
        """Broadcasts JSON message to all connected clients."""
        if not self.active_connections:
            return

        payload = json.dumps(message)
        dead_connections = []

        async with self._lock:
            for connection in self.active_connections:
                try:
                    await connection.send_text(payload)
                except Exception:
                    dead_connections.append(connection)

            for dead in dead_connections:
                if dead in self.active_connections:
                    self.active_connections.remove(dead)

    async def emit_event(
        self,
        event_type: str,
        stage: str,
        status: str,
        message: str,
        data: Optional[Dict[str, Any]] = None
    ):
        """Constructs structured telemetry event and broadcasts it over WebSocket."""
        event_payload = {
            "id": int(time.time() * 1000),
            "eventType": event_type,
            "stage": stage,
            "status": status,
            "message": message,
            "data": data or {},
            "timestamp": datetime.utcnow().isoformat()
        }
        await self.broadcast(event_payload)
        try:
            await db_manager.log_event(event_type, stage, status, message, data)
        except Exception as e:
            logger.debug(f"Failed to log event in DB: {e}")


ws_manager = WebSocketFeedManager()


# --- FastAPI Application ---

app = FastAPI(
    title="PokeBot 24/7 Sniper & OCI Remote Control API",
    version="2.1.0",
    description="Secure REST API and Real-Time WebSocket Telemetry Server for automated Pokémon card monitoring & purchasing on OCI."
)

# Enable CORS for remote browser management
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*", "X-API-Key", "Authorization", "Content-Type"],
)

# Reference to the running bot instance and memory state (injected by main.py)
bot_state = {
    "status": "ONLINE",  # ONLINE, PAUSED, IN_CHECKOUT, RATE_LIMITED, KILLSWITCH_ENGAGED, STOPPED
    "start_time": time.time(),
    "last_poll_time": None,
    "last_purchase_time": None,
    "monitor_instance": None,
    "buyer_instance": None,
    "is_paused": False,
    "killswitch_engaged": False,
    "cooldown_until": 0.0,
}


def get_container_memory_usage() -> Dict[str, Any]:
    """Inspects container memory usage via resource module and /proc fallback."""
    rss_mb = 0.0
    total_mb = 1024.0

    # 1. Try python resource module (Linux getrusage)
    try:
        usage = resource.getrusage(resource.RUSAGE_SELF)
        # ru_maxrss is in KB on Linux
        rss_mb = round(usage.ru_maxrss / 1024.0, 1)
    except Exception:
        pass

    # 2. Try psutil if available
    try:
        import psutil
        process = psutil.Process(os.getpid())
        mem_info = process.memory_info()
        rss_mb = round(mem_info.rss / (1024.0 * 1024.0), 1)
        total_mb = round(psutil.virtual_memory().total / (1024.0 * 1024.0), 1)
    except Exception:
        # Fallback to /proc/meminfo on Linux
        try:
            if os.path.exists("/proc/meminfo"):
                with open("/proc/meminfo", "r") as f:
                    for line in f:
                        if line.startswith("MemTotal:"):
                            parts = line.split()
                            total_mb = round(int(parts[1]) / 1024.0, 1)
                            break
        except Exception:
            pass

    pct = round((rss_mb / total_mb) * 100.0, 1) if total_mb > 0 else 0.0
    return {
        "rss": rss_mb,
        "totalSystemMb": total_mb,
        "usagePercent": pct,
    }


def format_uptime(seconds: int) -> str:
    """Formats uptime seconds into readable string (e.g., '2d 4h 12m 30s')."""
    days, rem = divmod(seconds, 86400)
    hours, rem = divmod(rem, 3600)
    mins, secs = divmod(rem, 60)
    parts = []
    if days > 0:
        parts.append(f"{days}d")
    if hours > 0 or days > 0:
        parts.append(f"{hours}h")
    parts.append(f"{mins}m")
    parts.append(f"{secs}s")
    return " ".join(parts)


# --- 1. Container & Bot Health ---

@app.get("/api/health")
async def get_container_health(is_authed: bool = Depends(optional_api_key)):
    """
    Public or authenticated container health check.
    Returns uptime, memory usage, platform details, and runner status.
    """
    uptime_sec = int(time.time() - bot_state["start_time"])
    mem = get_container_memory_usage()

    runner = "running"
    if bot_state["killswitch_engaged"]:
        runner = "killswitch"
    elif bot_state["is_paused"]:
        runner = "paused"

    return {
        "status": "healthy" if not bot_state["killswitch_engaged"] else "warning",
        "uptimeSeconds": uptime_sec,
        "uptimeFormatted": format_uptime(uptime_sec),
        "memoryMb": mem,
        "runnerStatus": runner,
        "timestamp": datetime.utcnow().isoformat(),
        "version": "2.1.0",
        "pythonVersion": platform.python_version(),
        "host": platform.node() if is_authed else "oci-container",
    }


# --- 2. Live Bot Statistics & Budget ---

@app.get("/api/stats", dependencies=[Depends(verify_api_key)])
async def get_bot_stats():
    """
    Returns total purchases count, total spent, daily spending cap,
    remaining budget, and last scan timestamp.
    Secured via X-API-Key header.
    """
    stats = await db_manager.get_bot_stats()
    # Sync with memory runner status
    stats["is_paused"] = bot_state["is_paused"] or stats["is_paused"]
    stats["isPaused"] = stats["is_paused"]
    return stats


# --- 3. Immediate Bot State Toggle ---

@app.post("/api/bot/toggle", dependencies=[Depends(verify_api_key)])
async def toggle_bot_state():
    """
    Toggles bot running state between 'running' and 'paused'.
    Secured via X-API-Key header.
    """
    if bot_state["killswitch_engaged"]:
        raise HTTPException(
            status_code=400,
            detail="Cannot toggle running state while Emergency Killswitch is engaged. Reset killswitch first."
        )

    # Invert current state
    new_paused_state = not bot_state["is_paused"]
    bot_state["is_paused"] = new_paused_state
    bot_state["status"] = "PAUSED" if new_paused_state else "ONLINE"

    # Persist in SQLite
    await db_manager.set_bot_paused(new_paused_state)

    status_str = "paused" if new_paused_state else "running"
    await ws_manager.emit_event(
        event_type="STATUS_CHANGE",
        stage="POLLER",
        status="warning" if new_paused_state else "success",
        message=f"Bot monitoring toggled to {status_str.upper()} by remote administrator."
    )

    logger.info(f"Bot toggled to: {status_str.upper()}")
    return {
        "status": status_str,
        "is_paused": new_paused_state,
        "isPaused": new_paused_state,
        "message": f"Bot is now {status_str}."
    }


# --- 4. Target Watchlist Management ---

@app.get("/api/targets", dependencies=[Depends(verify_api_key)])
async def list_targets():
    """
    Returns all watchlist items from SQLite.
    Secured via X-API-Key header.
    """
    targets = await db_manager.get_all_targets()
    return [t.to_dict() for t in targets]


@app.post("/api/targets", status_code=status.HTTP_201_CREATED, dependencies=[Depends(verify_api_key)])
async def add_target(req: TargetCreateRequest):
    """
    Adds a new target card with Pydantic validation.
    Secured via X-API-Key header.
    """
    target_data = req.model_dump()
    item = await db_manager.create_target(target_data)

    await ws_manager.emit_event(
        event_type="TARGET_CREATED",
        stage="EVALUATION",
        status="success",
        message=f"Added target rule: '{item.name}' (Max: ${item.max_price:.2f})",
        data=item.to_dict()
    )
    return item.to_dict()


@app.put("/api/targets/{target_id}", dependencies=[Depends(verify_api_key)])
async def update_target(target_id: str, req: TargetUpdateRequest):
    """
    Updates target details (price limit, condition, enabled/disabled).
    Secured via X-API-Key header.
    """
    update_data = {k: v for k, v in req.model_dump().items() if v is not None}
    item = await db_manager.update_target(target_id, update_data)
    if not item:
        raise HTTPException(status_code=404, detail=f"Target card ID '{target_id}' not found.")

    await ws_manager.emit_event(
        event_type="TARGET_UPDATED",
        stage="EVALUATION",
        status="info",
        message=f"Updated target rule: '{item.name}'",
        data=item.to_dict()
    )
    return item.to_dict()


@app.delete("/api/targets/{target_id}", dependencies=[Depends(verify_api_key)])
async def delete_target(target_id: str):
    """
    Removes a target card from SQLite.
    Secured via X-API-Key header.
    """
    deleted = await db_manager.delete_target(target_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Target card ID '{target_id}' not found.")

    await ws_manager.emit_event(
        event_type="TARGET_DELETED",
        stage="EVALUATION",
        status="warning",
        message=f"Removed target card rule ID '{target_id}'"
    )
    return {"message": "Target card removed successfully", "id": target_id, "targetId": target_id}


# --- 5. Purchase History Log ---

@app.get("/api/purchases", dependencies=[Depends(verify_api_key)])
async def list_purchases(limit: int = Query(50, ge=1, le=200)):
    """
    Returns chronological list of completed purchases and order attempts.
    Secured via X-API-Key header.
    """
    purchases = await db_manager.get_purchases(limit=limit)
    return [p.to_dict() for p in purchases]


# --- 6. Extended Control & Telemetry Endpoints (Backward Compatible) ---

@app.get("/api/status")
async def get_bot_status():
    """Returns comprehensive bot status and metrics."""
    spent_today, purchase_count_today, last_time = await db_manager.get_today_spent_and_count()
    active_targets = await db_manager.get_active_targets()
    cfg = await db_manager.get_bot_config()

    daily_budget_cap = cfg["daily_budget_limit"]
    now = time.time()
    cooldown_remaining = max(0, int(bot_state["cooldown_until"] - now))

    current_status = bot_state["status"]
    if bot_state["killswitch_engaged"]:
        current_status = "KILLSWITCH_ENGAGED"
    elif bot_state["is_paused"]:
        current_status = "PAUSED"

    return {
        "status": current_status,
        "uptimeSeconds": int(time.time() - bot_state["start_time"]),
        "dailySpent": spent_today,
        "dailyBudgetCap": daily_budget_cap,
        "dailyPurchases": purchase_count_today,
        "maxDailyPurchases": int(await db_manager.get_setting("max_daily_purchases", str(settings.MAX_DAILY_PURCHASES))),
        "budgetUtilizationPercent": round((spent_today / daily_budget_cap) * 100.0, 1) if daily_budget_cap > 0 else 0.0,
        "activeTargetsCount": len(active_targets),
        "lastPurchaseTime": last_time.isoformat() if last_time else None,
        "cooldownActive": cooldown_remaining > 0,
        "cooldownRemainingSeconds": cooldown_remaining,
        "enableAutoBuy": (await db_manager.get_setting("enable_auto_buy", str(settings.ENABLE_AUTO_BUY).lower())) == "true",
        "buyDryRun": (await db_manager.get_setting("buy_dry_run", str(settings.BUY_DRY_RUN).lower())) == "true",
        "searchQuery": await db_manager.get_setting("search_query", settings.SEARCH_QUERY),
        "killswitchEngaged": bot_state["killswitch_engaged"],
        "wsClientsCount": len(ws_manager.active_connections)
    }


@app.post("/api/control/pause", dependencies=[Depends(verify_api_key)])
async def pause_bot():
    bot_state["is_paused"] = True
    bot_state["status"] = "PAUSED"
    await db_manager.set_bot_paused(True)
    await ws_manager.emit_event(
        event_type="STATUS_CHANGE",
        stage="POLLER",
        status="warning",
        message="Monitoring loop paused."
    )
    return {"message": "Bot monitoring paused successfully.", "status": "PAUSED"}


@app.post("/api/control/resume", dependencies=[Depends(verify_api_key)])
async def resume_bot():
    if bot_state["killswitch_engaged"]:
        raise HTTPException(status_code=400, detail="Cannot resume while Killswitch is engaged.")
    bot_state["is_paused"] = False
    bot_state["status"] = "ONLINE"
    await db_manager.set_bot_paused(False)
    await ws_manager.emit_event(
        event_type="STATUS_CHANGE",
        stage="POLLER",
        status="success",
        message="Monitoring loop resumed."
    )
    return {"message": "Bot monitoring resumed successfully.", "status": "ONLINE"}


@app.post("/api/control/kill", dependencies=[Depends(verify_api_key)])
async def emergency_killswitch():
    bot_state["killswitch_engaged"] = True
    bot_state["is_paused"] = True
    bot_state["status"] = "KILLSWITCH_ENGAGED"
    await db_manager.set_setting("enable_auto_buy", "false")
    await db_manager.set_bot_paused(True)
    await ws_manager.emit_event(
        event_type="KILLSWITCH_ENGAGED",
        stage="TIER_2_BUY",
        status="error",
        message="EMERGENCY KILLSWITCH ACTIVATED: Operations frozen."
    )
    return {"message": "Emergency killswitch triggered.", "status": "KILLSWITCH_ENGAGED"}


@app.post("/api/control/reset-killswitch", dependencies=[Depends(verify_api_key)])
async def reset_killswitch():
    bot_state["killswitch_engaged"] = False
    bot_state["is_paused"] = False
    bot_state["status"] = "ONLINE"
    await db_manager.set_bot_paused(False)
    await ws_manager.emit_event(
        event_type="STATUS_CHANGE",
        stage="POLLER",
        status="info",
        message="Emergency killswitch reset."
    )
    return {"message": "Emergency killswitch reset successfully.", "status": "ONLINE"}


@app.post("/api/control/trigger-poll", dependencies=[Depends(verify_api_key)])
async def trigger_manual_poll():
    if bot_state["monitor_instance"]:
        asyncio.create_task(bot_state["monitor_instance"].poll_cycle())
        return {"message": "Manual poll cycle scheduled."}
    return {"message": "Monitor instance not ready yet."}


@app.patch("/api/targets/{target_id}/toggle", dependencies=[Depends(verify_api_key)])
async def toggle_target_patch(target_id: str):
    item = await db_manager.toggle_target(target_id)
    if not item:
        raise HTTPException(status_code=404, detail="Target card not found")
    status_str = "Enabled" if item.enabled else "Disabled"
    await ws_manager.emit_event(
        event_type="TARGET_TOGGLED",
        stage="EVALUATION",
        status="info",
        message=f"{status_str} target rule '{item.name}'",
        data=item.to_dict()
    )
    return item.to_dict()


@app.get("/api/logs/purchases")
async def get_purchase_logs_alias(limit: int = Query(50, ge=1, le=200)):
    logs = await db_manager.get_purchase_logs(limit=limit)
    return [l.to_dict() for l in logs]


@app.get("/api/settings", dependencies=[Depends(verify_api_key)])
async def get_all_settings():
    return await db_manager.get_all_settings()


@app.put("/api/settings", dependencies=[Depends(verify_api_key)])
async def update_settings(req: SettingsUpdateRequest):
    if req.enableAutoBuy is not None:
        await db_manager.set_setting("enable_auto_buy", str(req.enableAutoBuy).lower())
    if req.buyDryRun is not None:
        await db_manager.set_setting("buy_dry_run", str(req.buyDryRun).lower())
    if req.maxDailyPurchases is not None:
        await db_manager.set_setting("max_daily_purchases", str(req.maxDailyPurchases))
    if req.totalBudgetCapUsd is not None:
        await db_manager.set_setting("total_budget_cap_usd", str(req.totalBudgetCapUsd))
        await db_manager.update_bot_config({"daily_budget_limit": req.totalBudgetCapUsd})
    if req.cooldownSeconds is not None:
        await db_manager.set_setting("cooldown_seconds", str(req.cooldownSeconds))
    if req.searchQuery is not None:
        await db_manager.set_setting("search_query", req.searchQuery)

    return await db_manager.get_all_settings()


@app.post("/api/pricing/evaluate")
async def test_pricing_arbitrage(req: PricingCheckRequest):
    total_cost = req.price + (req.shipping or 0.0)
    result = await pricing_service.evaluate_arbitrage(
        listing_title=req.title,
        total_price=total_cost,
        set_name=req.setName,
        min_discount_percent=req.minDiscountPercent or 15.0
    )
    return result


# --- WebSocket Stream Endpoint ---

@app.websocket("/ws/live-feed")
async def websocket_live_feed(websocket: WebSocket):
    """Real-time streaming WebSocket endpoint for the remote React dashboard."""
    await ws_manager.connect(websocket)

    spent, count, _ = await db_manager.get_today_spent_and_count()
    await websocket.send_text(json.dumps({
        "eventType": "CONNECTED",
        "stage": "POLLER",
        "status": "success",
        "message": "Connected to PokeBot OCI 24/7 Live Telemetry Feed.",
        "data": {
            "status": bot_state["status"],
            "spentToday": spent,
            "purchasesToday": count,
            "killswitchEngaged": bot_state["killswitch_engaged"]
        },
        "timestamp": datetime.utcnow().isoformat()
    }))

    try:
        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("type") == "PING":
                    await websocket.send_text(json.dumps({"type": "PONG", "timestamp": time.time()}))
            except Exception:
                pass
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket)
    except Exception as e:
        logger.debug(f"WebSocket error: {e}")
        await ws_manager.disconnect(websocket)
