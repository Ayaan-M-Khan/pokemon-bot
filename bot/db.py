"""
Database and Persistence Module for PokeBot.
Implements async SQLite storage using SQLAlchemy with models for:
- WatchlistItems / targets (id, name, set, condition, max_price, enabled, created_at)
- PurchaseLogs / purchase history (id, timestamp, card_name, price_paid, seller_rating, status, listing_url)
- BotConfig (is_paused, daily_budget_limit, total_spent_today, last_scan_time)
- BotSettings (dynamic key-value fallback configurations)
- EventLogs (telemetry & alert event history)
- SeenListings (deduplication cache with TTL)
"""

import os
import json
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any, Tuple
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy import String, Float, Integer, Boolean, DateTime, Text, select, update, delete, desc, func
from loguru import logger
from config import settings


class Base(DeclarativeBase):
    pass


class WatchlistItem(Base):
    """
    Dynamic target card monitoring rule.
    Maps to requested SQLite schema:
    id, name, set, condition, max_price, enabled, created_at
    """
    __tablename__ = "targets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    set_name: Mapped[Optional[str]] = mapped_column("set", String(255), nullable=True)
    condition_raw: Mapped[Optional[str]] = mapped_column("condition", String(255), nullable=True, default="NM")
    condition_keywords_json: Mapped[str] = mapped_column(Text, default="[]")
    excluded_keywords_json: Mapped[str] = mapped_column(Text, default="[]")
    max_price: Mapped[float] = mapped_column(Float, nullable=False)
    min_seller_feedback_percent: Mapped[float] = mapped_column(Float, default=98.0)
    min_seller_feedback_count: Mapped[int] = mapped_column(Integer, default=25)
    min_market_discount_percent: Mapped[float] = mapped_column(Float, default=15.0)  # e.g. 15% under market
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    @property
    def set(self) -> Optional[str]:
        return self.set_name

    @set.setter
    def set(self, val: Optional[str]):
        self.set_name = val

    @property
    def condition(self) -> str:
        return self.condition_raw or "NM"

    @condition.setter
    def condition(self, val: str):
        self.condition_raw = val

    @property
    def condition_keywords(self) -> List[str]:
        try:
            items = json.loads(self.condition_keywords_json)
            if items:
                return items
        except Exception:
            pass
        if self.condition_raw:
            return [self.condition_raw]
        return ["NM", "Near Mint"]

    @condition_keywords.setter
    def condition_keywords(self, val: List[str]):
        self.condition_keywords_json = json.dumps(val)
        if val:
            self.condition_raw = val[0]

    @property
    def excluded_keywords(self) -> List[str]:
        try:
            return json.loads(self.excluded_keywords_json)
        except Exception:
            return []

    @excluded_keywords.setter
    def excluded_keywords(self, val: List[str]):
        self.excluded_keywords_json = json.dumps(val)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "set": self.set_name,
            "setName": self.set_name,
            "condition": self.condition,
            "conditionKeywords": self.condition_keywords,
            "excludedKeywords": self.excluded_keywords,
            "max_price": self.max_price,
            "maxPrice": self.max_price,
            "minSellerFeedbackPercent": self.min_seller_feedback_percent,
            "minSellerFeedbackCount": self.min_seller_feedback_count,
            "minMarketDiscountPercent": self.min_market_discount_percent,
            "enabled": self.enabled,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
        }


class PurchaseLog(Base):
    """
    Audit log of simulated or live automated purchases.
    Maps to requested SQLite schema:
    id, timestamp, card_name, price_paid, seller_rating, status, listing_url
    """
    __tablename__ = "purchases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    card_name: Mapped[str] = mapped_column(String(255), nullable=False)
    price_paid: Mapped[float] = mapped_column(Float, nullable=False)
    seller_rating: Mapped[float] = mapped_column(Float, default=99.0)
    status: Mapped[str] = mapped_column(String(64))  # SUCCESS, SIMULATED, FAILED, SKIPPED_BUDGET
    listing_url: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)

    # Extended telemetry fields
    listing_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    title: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    price: Mapped[float] = mapped_column(Float, default=0.0)
    shipping: Mapped[float] = mapped_column(Float, default=0.0)
    total_price: Mapped[float] = mapped_column(Float, default=0.0)
    seller_name: Mapped[str] = mapped_column(String(255), default="Unknown")
    platform: Mapped[str] = mapped_column(String(64), default="ebay")
    target_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    market_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    discount_percent: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    order_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    screenshot_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    def to_dict(self) -> Dict[str, Any]:
        iso_time = (self.timestamp or self.created_at or datetime.utcnow()).isoformat()
        return {
            "id": self.id,
            "timestamp": iso_time,
            "card_name": self.card_name or self.title or "Pokemon Card",
            "price_paid": self.price_paid or self.total_price or 0.0,
            "seller_rating": self.seller_rating or 99.0,
            "status": self.status,
            "listing_url": self.listing_url,
            # Backward-compatible fields
            "listingId": self.listing_id or str(self.id),
            "title": self.title or self.card_name,
            "price": self.price or self.price_paid,
            "shipping": self.shipping,
            "totalPrice": self.total_price or self.price_paid,
            "sellerName": self.seller_name,
            "platform": self.platform,
            "targetName": self.target_name or self.card_name,
            "marketPrice": self.market_price,
            "discountPercent": self.discount_percent,
            "orderId": self.order_id,
            "screenshotPath": self.screenshot_path,
            "errorMessage": self.error_message,
            "createdAt": iso_time,
        }


class BotConfigModel(Base):
    """
    Persistent bot configuration in SQLite.
    Maps to requested schema:
    is_paused, daily_budget_limit, total_spent_today, last_scan_time
    """
    __tablename__ = "bot_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    is_paused: Mapped[bool] = mapped_column(Boolean, default=False)
    daily_budget_limit: Mapped[float] = mapped_column(Float, default=300.0)
    total_spent_today: Mapped[float] = mapped_column(Float, default=0.0)
    last_scan_time: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "is_paused": self.is_paused,
            "isPaused": self.is_paused,
            "daily_budget_limit": self.daily_budget_limit,
            "dailyBudgetLimit": self.daily_budget_limit,
            "total_spent_today": self.total_spent_today,
            "totalSpentToday": self.total_spent_today,
            "last_scan_time": self.last_scan_time.isoformat() if self.last_scan_time else None,
            "lastScanTime": self.last_scan_time.isoformat() if self.last_scan_time else None,
        }


class EventLog(Base):
    """Real-time telemetry event history for diagnostic audits."""
    __tablename__ = "event_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_type: Mapped[str] = mapped_column(String(64), index=True)
    stage: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(32))
    message: Mapped[str] = mapped_column(Text)
    data_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

    def to_dict(self) -> Dict[str, Any]:
        data = None
        if self.data_json:
            try:
                data = json.loads(self.data_json)
            except Exception:
                data = self.data_json
        return {
            "id": self.id,
            "eventType": self.event_type,
            "stage": self.stage,
            "status": self.status,
            "message": self.message,
            "data": data,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }


class SeenListingRecord(Base):
    """Listing deduplication cache."""
    __tablename__ = "seen_listings"

    listing_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    platform: Mapped[str] = mapped_column(String(64), default="ebay")
    title: Mapped[str] = mapped_column(String(512))
    price: Mapped[float] = mapped_column(Float)
    shipping: Mapped[float] = mapped_column(Float, default=0.0)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class BotSetting(Base):
    """Dynamic key-value settings table."""
    __tablename__ = "bot_settings"

    key: Mapped[str] = mapped_column(String(128), primary_key=True)
    value: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DatabaseManager:
    """Async SQLAlchemy database manager and repository."""

    def __init__(self, db_path: str = settings.SQLITE_DB_PATH):
        os.makedirs(os.path.dirname(db_path) or ".", exist_ok=True)
        abs_path = os.path.abspath(db_path)
        self.db_url = f"sqlite+aiosqlite:///{abs_path}"
        self.engine = create_async_engine(self.db_url, echo=False)
        self.session_factory = async_sessionmaker(self.engine, expire_on_commit=False)

    async def init_db(self):
        """Create all tables and seed default targets and settings if empty."""
        async with self.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        await self.seed_initial_data()
        logger.success("Async SQLite database initialized successfully.")

    async def seed_initial_data(self):
        """Seed initial watchlist and default settings if table is empty."""
        async with self.session_factory() as session:
            count = await session.scalar(select(func.count(WatchlistItem.id)))
            if count == 0:
                logger.info("Seeding initial Pokemon card targets into database...")
                initial_targets = [
                    WatchlistItem(
                        id="target-charizard-base",
                        name="Charizard",
                        set_name="Base Set",
                        condition_raw="NM",
                        condition_keywords_json=json.dumps(["NM", "Near Mint", "PSA", "Mint", "CGC 8", "CGC 9", "PSA 8", "PSA 9", "PSA 10"]),
                        excluded_keywords_json=json.dumps(["proxy", "digital", "damaged", "replica", "custom", "reprint"]),
                        max_price=175.0,
                        min_seller_feedback_percent=98.0,
                        min_seller_feedback_count=30,
                        min_market_discount_percent=15.0,
                        enabled=True
                    ),
                    WatchlistItem(
                        id="target-umbreon-vmax",
                        name="Umbreon VMAX",
                        set_name="Evolving Skies",
                        condition_raw="Pack Fresh",
                        condition_keywords_json=json.dumps(["NM", "Near Mint", "Pack Fresh", "PSA 9", "PSA 10", "Alt Art"]),
                        excluded_keywords_json=json.dumps(["oversized", "jumbo", "digital", "fake"]),
                        max_price=450.0,
                        min_seller_feedback_percent=99.0,
                        min_seller_feedback_count=50,
                        min_market_discount_percent=12.0,
                        enabled=True
                    ),
                    WatchlistItem(
                        id="target-gengar-vmax",
                        name="Gengar VMAX",
                        set_name="Fusion Strike",
                        condition_raw="NM",
                        condition_keywords_json=json.dumps(["NM", "Near Mint", "Alt Art"]),
                        excluded_keywords_json=json.dumps(["damaged", "proxy", "code"]),
                        max_price=220.0,
                        min_seller_feedback_percent=98.5,
                        min_seller_feedback_count=25,
                        min_market_discount_percent=15.0,
                        enabled=True
                    )
                ]
                session.add_all(initial_targets)
                await session.commit()

            # Seed BotConfig
            cfg = await session.get(BotConfigModel, 1)
            if not cfg:
                session.add(BotConfigModel(
                    id=1,
                    is_paused=False,
                    daily_budget_limit=settings.TOTAL_BUDGET_CAP_USD,
                    total_spent_today=0.0,
                    last_scan_time=None,
                ))
                await session.commit()

            # Seed default settings
            defaults = {
                "enable_auto_buy": str(settings.ENABLE_AUTO_BUY).lower(),
                "buy_dry_run": str(settings.BUY_DRY_RUN).lower(),
                "max_daily_purchases": str(settings.MAX_DAILY_PURCHASES),
                "total_budget_cap_usd": str(settings.TOTAL_BUDGET_CAP_USD),
                "cooldown_seconds": "120",
                "is_paused": "false",
                "is_killed": "false",
                "search_query": settings.SEARCH_QUERY,
            }
            for k, v in defaults.items():
                existing = await session.get(BotSetting, k)
                if not existing:
                    session.add(BotSetting(key=k, value=v))
            await session.commit()

    # --- Target Cards (Watchlist) CRUD ---

    async def get_all_targets(self) -> List[WatchlistItem]:
        """Returns all configured target rules."""
        async with self.session_factory() as session:
            result = await session.execute(
                select(WatchlistItem).order_by(desc(WatchlistItem.created_at))
            )
            return list(result.scalars().all())

    async def get_active_targets(self) -> List[WatchlistItem]:
        """Returns only enabled target cards."""
        async with self.session_factory() as session:
            result = await session.execute(
                select(WatchlistItem).where(WatchlistItem.enabled == True)
            )
            return list(result.scalars().all())

    async def get_target(self, target_id: str) -> Optional[WatchlistItem]:
        """Fetch single target by ID."""
        async with self.session_factory() as session:
            return await session.get(WatchlistItem, target_id)

    async def create_target(self, target_data: Dict[str, Any]) -> WatchlistItem:
        """Adds a new target rule."""
        import uuid
        target_id = target_data.get("id") or f"target-{uuid.uuid4().hex[:8]}"
        set_val = target_data.get("set") or target_data.get("setName")
        condition_val = target_data.get("condition") or "NM"
        cond_keywords = target_data.get("conditionKeywords") or [condition_val]
        excluded_keywords = target_data.get("excludedKeywords") or []
        max_price_val = float(target_data.get("max_price") or target_data.get("maxPrice") or 0.0)

        item = WatchlistItem(
            id=target_id,
            name=target_data["name"],
            set_name=set_val,
            condition_raw=condition_val,
            condition_keywords_json=json.dumps(cond_keywords),
            excluded_keywords_json=json.dumps(excluded_keywords),
            max_price=max_price_val,
            min_seller_feedback_percent=float(target_data.get("minSellerFeedbackPercent", 98.0)),
            min_seller_feedback_count=int(target_data.get("minSellerFeedbackCount", 25)),
            min_market_discount_percent=float(target_data.get("minMarketDiscountPercent", 15.0)),
            enabled=bool(target_data.get("enabled", True)),
            created_at=datetime.utcnow()
        )
        async with self.session_factory() as session:
            session.add(item)
            await session.commit()
            await session.refresh(item)
            return item

    async def update_target(self, target_id: str, target_data: Dict[str, Any]) -> Optional[WatchlistItem]:
        """Updates an existing target rule."""
        async with self.session_factory() as session:
            item = await session.get(WatchlistItem, target_id)
            if not item:
                return None

            if "name" in target_data and target_data["name"] is not None:
                item.name = target_data["name"]
            if "set" in target_data and target_data["set"] is not None:
                item.set_name = target_data["set"]
            elif "setName" in target_data and target_data["setName"] is not None:
                item.set_name = target_data["setName"]

            if "condition" in target_data and target_data["condition"] is not None:
                item.condition = target_data["condition"]
            if "conditionKeywords" in target_data and target_data["conditionKeywords"] is not None:
                item.condition_keywords = target_data["conditionKeywords"]
            if "excludedKeywords" in target_data and target_data["excludedKeywords"] is not None:
                item.excluded_keywords = target_data["excludedKeywords"]

            if "max_price" in target_data and target_data["max_price"] is not None:
                item.max_price = float(target_data["max_price"])
            elif "maxPrice" in target_data and target_data["maxPrice"] is not None:
                item.max_price = float(target_data["maxPrice"])

            if "minSellerFeedbackPercent" in target_data and target_data["minSellerFeedbackPercent"] is not None:
                item.min_seller_feedback_percent = float(target_data["minSellerFeedbackPercent"])
            if "minSellerFeedbackCount" in target_data and target_data["minSellerFeedbackCount"] is not None:
                item.min_seller_feedback_count = int(target_data["minSellerFeedbackCount"])
            if "minMarketDiscountPercent" in target_data and target_data["minMarketDiscountPercent"] is not None:
                item.min_market_discount_percent = float(target_data["minMarketDiscountPercent"])
            if "enabled" in target_data and target_data["enabled"] is not None:
                item.enabled = bool(target_data["enabled"])

            item.updated_at = datetime.utcnow()
            await session.commit()
            await session.refresh(item)
            return item

    async def toggle_target(self, target_id: str) -> Optional[WatchlistItem]:
        """Toggles a target rule enabled status."""
        async with self.session_factory() as session:
            item = await session.get(WatchlistItem, target_id)
            if not item:
                return None
            item.enabled = not item.enabled
            item.updated_at = datetime.utcnow()
            await session.commit()
            await session.refresh(item)
            return item

    async def delete_target(self, target_id: str) -> bool:
        """Deletes a target rule."""
        async with self.session_factory() as session:
            item = await session.get(WatchlistItem, target_id)
            if not item:
                return False
            await session.delete(item)
            await session.commit()
            return True

    # --- Deduplication ---

    async def is_seen(self, listing_id: str) -> bool:
        async with self.session_factory() as session:
            item = await session.get(SeenListingRecord, listing_id)
            return item is not None

    async def mark_seen(self, listing_id: str, platform: str, title: str, price: float, shipping: float):
        async with self.session_factory() as session:
            rec = SeenListingRecord(
                listing_id=listing_id,
                platform=platform,
                title=title,
                price=price,
                shipping=shipping,
                first_seen_at=datetime.utcnow()
            )
            await session.merge(rec)
            await session.commit()

    async def purge_seen_records(self, days_ttl: int = 7) -> int:
        cutoff = datetime.utcnow() - timedelta(days=days_ttl)
        async with self.session_factory() as session:
            result = await session.execute(
                delete(SeenListingRecord).where(SeenListingRecord.first_seen_at < cutoff)
            )
            await session.commit()
            return result.rowcount

    # --- Purchases & History ---

    async def record_purchase(self, data: Dict[str, Any]) -> PurchaseLog:
        """Records a completed or attempted purchase in SQLite."""
        card_name = data.get("card_name") or data.get("title") or data.get("target_name") or "Pokemon Card"
        price_paid = float(data.get("price_paid") or data.get("total_price") or data.get("price") or 0.0)
        seller_rating = float(data.get("seller_rating") or data.get("seller_feedback_percent") or 99.0)
        listing_url = data.get("listing_url") or data.get("url")

        async with self.session_factory() as session:
            log = PurchaseLog(
                card_name=card_name,
                price_paid=price_paid,
                seller_rating=seller_rating,
                status=data.get("status", "SUCCESS"),
                listing_url=listing_url,
                listing_id=data.get("listing_id"),
                title=data.get("title") or card_name,
                price=float(data.get("price", price_paid)),
                shipping=float(data.get("shipping", 0.0)),
                total_price=price_paid,
                seller_name=data.get("seller_name", "Unknown"),
                platform=data.get("platform", "ebay"),
                target_name=data.get("target_name", card_name),
                market_price=data.get("market_price"),
                discount_percent=data.get("discount_percent"),
                order_id=data.get("order_id"),
                screenshot_path=data.get("screenshot_path"),
                error_message=data.get("error_message"),
                timestamp=datetime.utcnow(),
                created_at=datetime.utcnow()
            )
            session.add(log)

            # If successful purchase, increment total_spent_today in BotConfigModel
            if data.get("status") in ("SUCCESS", "SIMULATED"):
                cfg = await session.get(BotConfigModel, 1)
                if cfg:
                    cfg.total_spent_today += price_paid
                    cfg.updated_at = datetime.utcnow()

            await session.commit()
            await session.refresh(log)
            return log

    async def get_purchases(self, limit: int = 50) -> List[PurchaseLog]:
        """Returns chronological list of completed purchases and order attempts."""
        async with self.session_factory() as session:
            result = await session.execute(
                select(PurchaseLog).order_by(desc(PurchaseLog.timestamp)).limit(limit)
            )
            return list(result.scalars().all())

    async def get_purchase_logs(self, limit: int = 50) -> List[PurchaseLog]:
        """Alias for get_purchases."""
        return await self.get_purchases(limit=limit)

    async def get_today_spent_and_count(self) -> Tuple[float, int, Optional[datetime]]:
        """Returns (total_spent_today, purchase_count_today, last_purchase_time)."""
        today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
        async with self.session_factory() as session:
            result = await session.execute(
                select(
                    func.coalesce(func.sum(PurchaseLog.price_paid), 0.0),
                    func.count(PurchaseLog.id),
                    func.max(PurchaseLog.timestamp)
                ).where(
                    PurchaseLog.timestamp >= today_start,
                    PurchaseLog.status.in_(["SUCCESS", "SIMULATED"])
                )
            )
            row = result.first()
            if row:
                spent, count, last_time = row
                return float(spent), int(count), last_time
            return 0.0, 0, None

    # --- Bot Configuration State ---

    async def get_bot_config(self) -> Dict[str, Any]:
        """Returns current bot configuration."""
        async with self.session_factory() as session:
            cfg = await session.get(BotConfigModel, 1)
            if not cfg:
                cfg = BotConfigModel(
                    id=1,
                    is_paused=False,
                    daily_budget_limit=settings.TOTAL_BUDGET_CAP_USD,
                    total_spent_today=0.0,
                    last_scan_time=None
                )
                session.add(cfg)
                await session.commit()
                await session.refresh(cfg)

            spent_today, _, _ = await self.get_today_spent_and_count()
            data = cfg.to_dict()
            data["total_spent_today"] = spent_today
            data["totalSpentToday"] = spent_today
            return data

    async def update_bot_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Updates bot configuration parameters in SQLite."""
        async with self.session_factory() as session:
            cfg = await session.get(BotConfigModel, 1)
            if not cfg:
                cfg = BotConfigModel(id=1)
                session.add(cfg)

            if "is_paused" in updates and updates["is_paused"] is not None:
                cfg.is_paused = bool(updates["is_paused"])
            elif "isPaused" in updates and updates["isPaused"] is not None:
                cfg.is_paused = bool(updates["isPaused"])

            if "daily_budget_limit" in updates and updates["daily_budget_limit"] is not None:
                cfg.daily_budget_limit = float(updates["daily_budget_limit"])
            elif "dailyBudgetLimit" in updates and updates["dailyBudgetLimit"] is not None:
                cfg.daily_budget_limit = float(updates["dailyBudgetLimit"])

            if "total_spent_today" in updates and updates["total_spent_today"] is not None:
                cfg.total_spent_today = float(updates["total_spent_today"])

            cfg.updated_at = datetime.utcnow()
            await session.commit()
            await session.refresh(cfg)
            return cfg.to_dict()

    async def toggle_bot_paused(self) -> bool:
        """Toggles bot is_paused state in SQLite."""
        async with self.session_factory() as session:
            cfg = await session.get(BotConfigModel, 1)
            if not cfg:
                cfg = BotConfigModel(id=1, is_paused=True)
                session.add(cfg)
            else:
                cfg.is_paused = not cfg.is_paused
                cfg.updated_at = datetime.utcnow()
            await session.commit()
            await session.refresh(cfg)
            # Sync with key-value setting
            await self.set_setting("is_paused", str(cfg.is_paused).lower())
            return cfg.is_paused

    async def set_bot_paused(self, is_paused: bool):
        """Sets is_paused directly."""
        async with self.session_factory() as session:
            cfg = await session.get(BotConfigModel, 1)
            if not cfg:
                cfg = BotConfigModel(id=1, is_paused=is_paused)
                session.add(cfg)
            else:
                cfg.is_paused = is_paused
                cfg.updated_at = datetime.utcnow()
            await session.commit()
            await self.set_setting("is_paused", str(is_paused).lower())

    async def update_last_scan_time(self) -> datetime:
        """Updates last scan timestamp."""
        now = datetime.utcnow()
        async with self.session_factory() as session:
            cfg = await session.get(BotConfigModel, 1)
            if cfg:
                cfg.last_scan_time = now
                await session.commit()
        return now

    async def get_bot_stats(self) -> Dict[str, Any]:
        """Calculates comprehensive bot statistics."""
        spent_today, count_today, last_purchase = await self.get_today_spent_and_count()
        cfg = await self.get_bot_config()
        daily_cap = cfg["daily_budget_limit"]
        remaining = max(0.0, round(daily_cap - spent_today, 2))
        utilization = round((spent_today / daily_cap) * 100.0, 1) if daily_cap > 0 else 0.0

        targets = await self.get_active_targets()

        # All-time total purchases count
        async with self.session_factory() as session:
            total_purchases = await session.scalar(
                select(func.count(PurchaseLog.id)).where(PurchaseLog.status.in_(["SUCCESS", "SIMULATED"]))
            ) or 0
            total_spent_all_time = await session.scalar(
                select(func.coalesce(func.sum(PurchaseLog.price_paid), 0.0)).where(
                    PurchaseLog.status.in_(["SUCCESS", "SIMULATED"])
                )
            ) or 0.0

        return {
            "total_purchases": total_purchases,
            "totalPurchases": total_purchases,
            "total_spent": round(float(total_spent_all_time), 2),
            "totalSpent": round(float(total_spent_all_time), 2),
            "total_spent_today": spent_today,
            "totalSpentToday": spent_today,
            "daily_spending_cap": daily_cap,
            "dailySpendingCap": daily_cap,
            "remaining_budget": remaining,
            "remainingBudget": remaining,
            "budget_utilization_percent": utilization,
            "budgetUtilizationPercent": utilization,
            "last_scan_time": cfg["last_scan_time"],
            "lastScanTime": cfg["last_scan_time"],
            "last_purchase_time": last_purchase.isoformat() if last_purchase else None,
            "lastPurchaseTime": last_purchase.isoformat() if last_purchase else None,
            "is_paused": cfg["is_paused"],
            "isPaused": cfg["is_paused"],
            "active_targets_count": len(targets),
            "activeTargetsCount": len(targets),
        }

    # --- Telemetry Events ---

    async def log_event(self, event_type: str, stage: str, status: str, message: str, data: Optional[Dict[str, Any]] = None):
        async with self.session_factory() as session:
            evt = EventLog(
                event_type=event_type,
                stage=stage,
                status=status,
                message=message,
                data_json=json.dumps(data) if data else None,
                timestamp=datetime.utcnow()
            )
            session.add(evt)
            await session.commit()

    async def get_recent_events(self, limit: int = 100) -> List[EventLog]:
        async with self.session_factory() as session:
            result = await session.execute(
                select(EventLog).order_by(desc(EventLog.timestamp)).limit(limit)
            )
            return list(result.scalars().all())

    # --- Key-Value Settings Fallback ---

    async def get_setting(self, key: str, default: Optional[str] = None) -> Optional[str]:
        async with self.session_factory() as session:
            item = await session.get(BotSetting, key)
            return item.value if item else default

    async def set_setting(self, key: str, value: str):
        async with self.session_factory() as session:
            item = await session.get(BotSetting, key)
            if item:
                item.value = value
                item.updated_at = datetime.utcnow()
            else:
                session.add(BotSetting(key=key, value=value))
            await session.commit()

    async def get_all_settings(self) -> Dict[str, str]:
        async with self.session_factory() as session:
            result = await session.execute(select(BotSetting))
            return {item.key: item.value for item in result.scalars().all()}


# Global database manager instance
db_manager = DatabaseManager()
