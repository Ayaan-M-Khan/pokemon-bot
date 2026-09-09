import asyncio
import os
import signal
import sys
import time
import uvicorn
from loguru import logger

from config import settings
from db import db_manager
from monitor import InventoryMonitor
from buyer import CardBuyer
from notifier import Notifier
from api import app as fastapi_app, ws_manager, bot_state


def setup_logging():
    """Configures high-performance structured logging with rotation and retention."""
    logger.remove()  # Remove default handler

    # 1. High-contrast console output
    logger.add(
        sys.stdout,
        format="<green>{time:YYYY-MM-DD HH:mm:ss.SSS}</green> | <level>{level: <8}</level> | <cyan>{name}</cyan>:<cyan>{line}</cyan> - <level>{message}</level>",
        level=settings.LOG_LEVEL,
        colorize=True,
    )

    # 2. Rotating file log
    os.makedirs(os.path.dirname(settings.LOG_FILE_PATH) or ".", exist_ok=True)
    logger.add(
        settings.LOG_FILE_PATH,
        format="{time:YYYY-MM-DD HH:mm:ss.SSS} | {level: <8} | {name}:{line} - {message}",
        level="DEBUG",
        rotation="10 MB",
        retention="7 days",
        compression="zip",
        enqueue=True,
    )


async def action_consumer(queue: asyncio.Queue, buyer: CardBuyer, notifier: Notifier):
    """
    Asynchronous consumer for card matches with dynamic budget guardrails & telemetry.
    Implements two-tier action:
      Tier 1: Instant webhook notification & WebSocket broadcast
      Tier 2: Headless Playwright checkout execution with budget & cooldown checks
    """
    logger.info("Started action consumer worker with budget guardrails.")
    while True:
        try:
            listing, target = await queue.get()
            target_name = target.name if hasattr(target, "name") else target.get("name", "Card")
            logger.info(f"Processing matched listing from queue: '{listing['title']}' (${listing['total_price']:.2f})")

            # 1. Tier 1: Fast alert (notify user immediately that card was spotted)
            await notifier.send_match_alert(
                listing=listing,
                matched_target=target,
                tier="TIER_1_ALERT",
                execution_status="DISCOVERED"
            )

            await ws_manager.emit_event(
                event_type="MATCH_ALERT",
                stage="TIER_1_ALERT",
                status="success",
                message=f"Dispatched Tier 1 restock alert for '{listing['title']}' (${listing['total_price']:.2f})",
                data={"listing": listing, "targetName": target_name}
            )

            # 2. Check Auto-Buy & Safety Guardrails
            auto_buy_setting = await db_manager.get_setting("enable_auto_buy", str(settings.ENABLE_AUTO_BUY).lower())
            is_auto_buy_enabled = auto_buy_setting == "true" and not bot_state["killswitch_engaged"]

            if not is_auto_buy_enabled:
                logger.info("Auto-buy disabled (safety alert mode). Skipped Tier 2 checkout.")
                queue.task_done()
                continue

            # Check daily budget cap and purchase count guardrails
            spent_today, purchases_today, _ = await db_manager.get_today_spent_and_count()
            cap_val = float(await db_manager.get_setting("total_budget_cap_usd", str(settings.TOTAL_BUDGET_CAP_USD)))
            max_purchases = int(await db_manager.get_setting("max_daily_purchases", str(settings.MAX_DAILY_PURCHASES)))
            cooldown_seconds = int(await db_manager.get_setting("cooldown_seconds", "120"))

            now = time.time()
            if bot_state["cooldown_until"] > now:
                remain = int(bot_state["cooldown_until"] - now)
                msg = f"Purchase cooldown active ({remain}s remaining). Skipping auto-buy."
                logger.warning(msg)
                await ws_manager.emit_event(
                    event_type="CHECKOUT_SKIPPED",
                    stage="TIER_2_BUY",
                    status="warning",
                    message=msg,
                    data={"listing": listing, "reason": "COOLDOWN_ACTIVE"}
                )
                await db_manager.record_purchase({
                    "listing_id": listing["id"],
                    "title": listing["title"],
                    "price": listing["price"],
                    "shipping": listing["shipping"],
                    "total_price": listing["total_price"],
                    "seller_name": listing["seller_name"],
                    "platform": listing["platform"],
                    "target_name": target_name,
                    "market_price": listing.get("market_price"),
                    "discount_percent": listing.get("discount_percent"),
                    "status": "SKIPPED_COOLDOWN",
                    "error_message": msg
                })
                queue.task_done()
                continue

            if purchases_today >= max_purchases:
                msg = f"Daily purchase limit reached ({purchases_today}/{max_purchases}). Skipping auto-buy."
                logger.warning(msg)
                await ws_manager.emit_event(
                    event_type="CHECKOUT_SKIPPED",
                    stage="TIER_2_BUY",
                    status="warning",
                    message=msg,
                    data={"listing": listing, "reason": "MAX_PURCHASES_EXCEEDED"}
                )
                await db_manager.record_purchase({
                    "listing_id": listing["id"],
                    "title": listing["title"],
                    "price": listing["price"],
                    "shipping": listing["shipping"],
                    "total_price": listing["total_price"],
                    "seller_name": listing["seller_name"],
                    "platform": listing["platform"],
                    "target_name": target_name,
                    "market_price": listing.get("market_price"),
                    "discount_percent": listing.get("discount_percent"),
                    "status": "SKIPPED_MAX_PURCHASES",
                    "error_message": msg
                })
                queue.task_done()
                continue

            if (spent_today + listing["total_price"]) > cap_val:
                msg = f"Budget cap exceeded: ${spent_today + listing['total_price']:.2f} > cap ${cap_val:.2f}. Skipping auto-buy."
                logger.warning(msg)
                await ws_manager.emit_event(
                    event_type="CHECKOUT_SKIPPED",
                    stage="TIER_2_BUY",
                    status="warning",
                    message=msg,
                    data={"listing": listing, "reason": "BUDGET_CAP_EXCEEDED"}
                )
                await db_manager.record_purchase({
                    "listing_id": listing["id"],
                    "title": listing["title"],
                    "price": listing["price"],
                    "shipping": listing["shipping"],
                    "total_price": listing["total_price"],
                    "seller_name": listing["seller_name"],
                    "platform": listing["platform"],
                    "target_name": target_name,
                    "market_price": listing.get("market_price"),
                    "discount_percent": listing.get("discount_percent"),
                    "status": "SKIPPED_BUDGET_CAP",
                    "error_message": msg
                })
                queue.task_done()
                continue

            # 3. Execute Tier 2 automated checkout
            bot_state["status"] = "IN_CHECKOUT"
            await ws_manager.emit_event(
                event_type="CHECKOUT_INITIATED",
                stage="TIER_2_BUY",
                status="info",
                message=f"Entering checkout tunnel for '{listing['title']}' (${listing['total_price']:.2f})...",
                data={"listing": listing}
            )

            tier, status_out, err_msg = await buyer.process_purchase(listing, target)

            # Set cooldown
            bot_state["cooldown_until"] = time.time() + cooldown_seconds
            bot_state["status"] = "ONLINE"

            # Record purchase in database
            await db_manager.record_purchase({
                "listing_id": listing["id"],
                "title": listing["title"],
                "price": listing["price"],
                "shipping": listing["shipping"],
                "total_price": listing["total_price"],
                "seller_name": listing["seller_name"],
                "platform": listing["platform"],
                "target_name": target_name,
                "market_price": listing.get("market_price"),
                "discount_percent": listing.get("discount_percent"),
                "status": status_out,
                "error_message": err_msg
            })

            # Send follow-up alert with checkout outcome
            await notifier.send_match_alert(
                listing=listing,
                matched_target=target,
                tier=tier,
                execution_status=status_out,
                error_message=err_msg
            )

            status_color = "success" if status_out in ("SUCCESS", "SIMULATED") else "error"
            await ws_manager.emit_event(
                event_type="CHECKOUT_RESULT",
                stage="TIER_2_BUY",
                status=status_color,
                message=f"Checkout {status_out}: {listing['title']} (${listing['total_price']:.2f}) - {err_msg or 'OK'}",
                data={"listing": listing, "status": status_out, "details": err_msg}
            )

            queue.task_done()
        except asyncio.CancelledError:
            logger.info("Action consumer received shutdown signal.")
            break
        except Exception as exc:
            logger.error(f"Error in action consumer worker: {exc}")
            await asyncio.sleep(1.0)


async def run_fastapi_server(port: int = 8000):
    """Runs the FastAPI server with Uvicorn in the asyncio event loop."""
    config = uvicorn.Config(
        app=fastapi_app,
        host="0.0.0.0",
        port=port,
        log_level="warning",
        access_log=False
    )
    server = uvicorn.Server(config)
    logger.info(f"FastAPI and WebSocket bridge listening at http://0.0.0.0:{port}")
    await server.serve()


async def main():
    """Main application orchestrator co-locating FastAPI, WebSocket, and 24/7 sniper daemon."""
    setup_logging()
    logger.info("=" * 65)
    logger.info("POKEBOT 24/7 INVENTORY SNIPER & TELEMETRY ENGINE - PHASE 2")
    logger.info(f"FastAPI Server: http://0.0.0.0:8000")
    logger.info(f"WebSocket Live Feed: ws://0.0.0.0:8000/ws/live-feed")
    logger.info(f"Auto-Buy Default: {'ENABLED' if settings.ENABLE_AUTO_BUY else 'DISABLED (Safety Mode)'}")
    logger.info(f"Dry Run Default: {'YES (Simulate)' if settings.BUY_DRY_RUN else 'LIVE PURCHASE ARMED'}")
    logger.info("=" * 65)

    # 1. Initialize Async Database & seed default targets
    await db_manager.init_db()

    # Synchronize running state with persisted SQLite configuration
    cfg = await db_manager.get_bot_config()
    bot_state["is_paused"] = bool(cfg.get("is_paused", False))
    if bot_state["is_paused"]:
        bot_state["status"] = "PAUSED"

    api_key = os.getenv("BOT_API_KEY", settings.BOT_API_KEY)
    masked_key = f"{api_key[:4]}...{api_key[-4:]}" if len(api_key) > 8 else "***"
    logger.info(f"API Authentication: Active via X-API-Key (Key: {masked_key})")

    # 2. Instantiate system components
    action_queue = asyncio.Queue()
    notifier = Notifier()
    buyer = CardBuyer()
    monitor = InventoryMonitor(action_queue=action_queue, ws_manager=ws_manager, bot_state_ref=bot_state)

    bot_state["monitor_instance"] = monitor
    bot_state["buyer_instance"] = buyer

    # 3. Setup signals for graceful shutdown
    loop = asyncio.get_running_loop()
    stop_event = asyncio.Event()

    def request_shutdown(signame):
        logger.warning(f"Received signal {signame}. Initiating graceful shutdown...")
        monitor.stop()
        stop_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, lambda s=sig: request_shutdown(s.name))
        except NotImplementedError:
            pass

    # 4. Launch concurrent async tasks
    api_task = asyncio.create_task(run_fastapi_server(port=8000))
    consumer_task = asyncio.create_task(action_consumer(action_queue, buyer, notifier))
    monitor_task = asyncio.create_task(monitor.run())
    telegram_task = asyncio.create_task(notifier.run_command_listener(bot_state, db_manager, ws_manager))

    try:
        await stop_event.wait()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Shutdown initiated by keyboard interrupt.")
    finally:
        logger.info("Cancelling background tasks...")
        monitor_task.cancel()
        consumer_task.cancel()
        telegram_task.cancel()
        api_task.cancel()

        await asyncio.gather(monitor_task, consumer_task, telegram_task, api_task, return_exceptions=True)

        logger.info("Cleaning up resources...")
        await buyer.close()
        await notifier.close()
        logger.success("Graceful shutdown completed. Good hunting!")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit):
        pass
