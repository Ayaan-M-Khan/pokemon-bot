import asyncio
import os
import signal
import sys
from loguru import logger
from config import settings
from monitor import InventoryMonitor
from buyer import CardBuyer
from notifier import Notifier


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
    Asynchronous consumer for card matches.
    Implements two-tier action:
      Tier 1: Instant webhook notification (fast path)
      Tier 2: Headless Playwright checkout execution / simulation
    """
    logger.info("Started action consumer worker.")
    while True:
        try:
            listing, target = await queue.get()
            logger.info(f"Processing matched listing from queue: '{listing['title']}' (${listing['total_price']:.2f})")

            # 1. Tier 1: Fast alert (notify user immediately that card was spotted)
            await notifier.send_match_alert(
                listing=listing,
                matched_target=target,
                tier="TIER_1_ALERT",
                execution_status="DISCOVERED"
            )

            # 2. Tier 2: Automated checkout execution / dry-run simulation
            if settings.ENABLE_AUTO_BUY:
                logger.info(f"Auto-buy enabled! Proceeding to Tier 2 checkout for {listing['id']}...")
                tier, status, err_msg = await buyer.process_purchase(listing, target)

                # Send follow-up alert with checkout outcome
                await notifier.send_match_alert(
                    listing=listing,
                    matched_target=target,
                    tier=tier,
                    execution_status=status,
                    error_message=err_msg
                )
            else:
                logger.info("Auto-buy disabled (safety mode). Dispatched alert only.")

            queue.task_done()
        except asyncio.CancelledError:
            logger.info("Action consumer received shutdown signal.")
            break
        except Exception as exc:
            logger.error(f"Error in action consumer worker: {exc}")
            await asyncio.sleep(1.0)


async def main():
    """Main application orchestrator."""
    setup_logging()
    logger.info("=" * 60)
    logger.info("POKEBOT 24/7 INVENTORY MONITOR & AUTOMATED PURCHASER")
    logger.info(f"Search Query: '{settings.SEARCH_QUERY}'")
    logger.info(f"Auto-Buy: {'ENABLED' if settings.ENABLE_AUTO_BUY else 'DISABLED (Safety Alert Mode)'}")
    logger.info(f"Dry Run: {'YES (Will not click final pay)' if settings.BUY_DRY_RUN else 'LIVE PURCHASE ARMED'}")
    logger.info(f"Daily Purchase Limit: {settings.MAX_DAILY_PURCHASES} items / ${settings.TOTAL_BUDGET_CAP_USD:.2f} max")
    logger.info("=" * 60)

    action_queue = asyncio.Queue()
    notifier = Notifier()
    buyer = CardBuyer()
    monitor = InventoryMonitor(action_queue=action_queue)

    # Setup async worker tasks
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
            # Signal handling on non-Unix platforms (e.g., Windows development)
            pass

    consumer_task = asyncio.create_task(action_consumer(action_queue, buyer, notifier))
    monitor_task = asyncio.create_task(monitor.run())

    try:
        # Wait until shutdown requested
        await stop_event.wait()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Shutdown initiated by keyboard interrupt.")
    finally:
        logger.info("Cancelling background tasks...")
        monitor_task.cancel()
        consumer_task.cancel()

        # Wait for tasks to cancel cleanly
        await asyncio.gather(monitor_task, consumer_task, return_exceptions=True)

        logger.info("Cleaning up resources...")
        await buyer.close()
        await notifier.close()
        logger.success("Graceful shutdown completed. Good hunting!")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit):
        pass
