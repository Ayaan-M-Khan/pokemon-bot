import asyncio
import os
import random
import re
from datetime import datetime
from typing import Any, Dict, Optional, Tuple
from playwright.async_api import async_playwright, BrowserContext, Page, Error as PlaywrightError
from loguru import logger
from config import settings


class PlaywrightStealthHelper:
    """Applies evasive stealth scripts to mask automated browser signatures."""

    @staticmethod
    async def inject_stealth_scripts(page: Page):
        """Overrides properties commonly flagged by anti-bot systems (Cloudflare, Akamai, Datadome)."""
        stealth_js = """
        () => {
            // Mask navigator.webdriver
            Object.defineProperty(navigator, 'webdriver', {
                get: () => undefined
            });

            // Mock Chrome runtime object
            window.chrome = {
                runtime: {},
                loadTimes: function() {},
                csi: function() {},
                app: {}
            };

            // Mock plugins array
            Object.defineProperty(navigator, 'plugins', {
                get: () => [1, 2, 3, 4, 5]
            });

            // Mock languages
            Object.defineProperty(navigator, 'languages', {
                get: () => ['en-US', 'en']
            });

            // Mask permissions query
            const originalQuery = window.navigator.permissions.query;
            window.navigator.permissions.query = (parameters) => (
                parameters.name === 'notifications' ?
                    Promise.resolve({ state: Notification.permission }) :
                    originalQuery(parameters)
            );
        }
        """
        await page.add_init_script(stealth_js)


class CardBuyer:
    """Automates headless browser checkout using persistent sessions."""

    def __init__(self):
        self.playwright = None
        self.context: Optional[BrowserContext] = None
        self.daily_purchase_count: int = 0
        self.daily_spent_usd: float = 0.0
        self.last_purchase_date: str = datetime.utcnow().strftime("%Y-%m-%d")

    async def initialize(self):
        """Initializes the persistent browser context with user profile session."""
        os.makedirs(settings.BROWSER_USER_DATA_DIR, exist_ok=True)
        os.makedirs("./data/screenshots", exist_ok=True)

        user_agent = random.choice(settings.USER_AGENTS)
        logger.info(f"Initializing Playwright browser context at '{settings.BROWSER_USER_DATA_DIR}'...")

        self.playwright = await async_playwright().start()

        launch_args = [
            "--disable-blink-features=AutomationControlled",
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-infobars",
            "--window-position=0,0",
            "--ignore-certifcate-errors",
            "--ignore-certifcate-errors-spki-list",
        ]

        proxy_config = None
        if settings.PROXY_SERVER:
            proxy_config = {"server": settings.PROXY_SERVER}

        self.context = await self.playwright.chromium.launch_persistent_context(
            user_data_dir=settings.BROWSER_USER_DATA_DIR,
            headless=settings.HEADLESS_BROWSER,
            slow_mo=settings.BROWSER_SLOW_MO,
            user_agent=user_agent,
            viewport={"width": 1366, "height": 768},
            locale="en-US",
            timezone_id="America/New_York",
            proxy=proxy_config,
            args=launch_args,
        )

        logger.success("Playwright persistent browser context launched.")

    async def close(self):
        """Closes browser context and releases Playwright resources."""
        if self.context:
            await self.context.close()
            self.context = None
        if self.playwright:
            await self.playwright.stop()
            self.playwright = None
        logger.info("Playwright browser context closed.")

    def _reset_daily_limits_if_new_day(self):
        current_date = datetime.utcnow().strftime("%Y-%m-%d")
        if current_date != self.last_purchase_date:
            self.daily_purchase_count = 0
            self.daily_spent_usd = 0.0
            self.last_purchase_date = current_date
            logger.info("Reset daily purchasing counters for new UTC day.")

    async def process_purchase(
        self,
        listing: Dict[str, Any],
        matched_target: Any
    ) -> Tuple[str, str, Optional[str]]:
        """
        Coordinates purchase execution or dry-run simulation.
        
        Returns:
            Tuple[tier, status, error_message]
        """
        self._reset_daily_limits_if_new_day()

        total_price = listing.get("price", 0.0) + listing.get("shipping", 0.0)

        # Circuit breaker checks
        if not settings.ENABLE_AUTO_BUY:
            return ("TIER_1_ALERT", "NOTIFICATION_ONLY", None)

        if self.daily_purchase_count >= settings.MAX_DAILY_PURCHASES:
            err = f"Daily purchase limit reached ({self.daily_purchase_count}/{settings.MAX_DAILY_PURCHASES})."
            logger.warning(err)
            return ("TIER_1_ALERT", "LIMIT_REACHED", err)

        if (self.daily_spent_usd + total_price) > settings.TOTAL_BUDGET_CAP_USD:
            err = f"Daily budget cap exceeded. Current: ${self.daily_spent_usd:.2f} + Item: ${total_price:.2f} > Cap: ${settings.TOTAL_BUDGET_CAP_USD:.2f}"
            logger.warning(err)
            return ("TIER_1_ALERT", "BUDGET_EXCEEDED", err)

        # Launch browser if not running
        if self.context is None:
            await self.initialize()

        page = await self.context.new_page()
        await PlaywrightStealthHelper.inject_stealth_scripts(page)

        screenshot_name = f"checkout_{listing.get('id', 'unknown')}_{int(datetime.utcnow().timestamp())}.png"
        screenshot_path = os.path.join("./data/screenshots", screenshot_name)

        try:
            logger.info(f"Navigating to listing: {listing.get('url')}")
            await page.goto(listing.get("url"), timeout=30000, wait_until="domcontentloaded")
            await asyncio.sleep(random.uniform(1.2, 2.4))  # Human pacing

            # 1. Verify Price on Page
            page_content = await page.content()
            if "This listing has ended" in page_content or "out of stock" in page_content.lower():
                await page.screenshot(path=screenshot_path)
                return ("TIER_2_AUTO_BUY", "FAILED", "Listing ended or sold before checkout could begin.")

            # 2. Find and Click 'Buy It Now'
            buy_button_selectors = [
                "#binBtn_btn",
                "a[data-testid='x-bin-action']",
                "button:has-text('Buy It Now')",
                "a:has-text('Buy It Now')",
                "#mainContent a:has-text('Buy It Now')"
            ]

            buy_button = None
            for sel in buy_button_selectors:
                el = page.locator(sel).first
                if await el.is_visible():
                    buy_button = el
                    break

            if not buy_button:
                # Check for 'Add to Cart' fallback
                cart_button = page.locator("a:has-text('Add to cart'), button:has-text('Add to cart')").first
                if await cart_button.is_visible():
                    logger.info("Buy It Now not found. Clicking Add to Cart...")
                    await cart_button.click()
                    await page.wait_for_load_state("domcontentloaded")
                    await asyncio.sleep(1.5)
                else:
                    await page.screenshot(path=screenshot_path)
                    return ("TIER_2_AUTO_BUY", "FAILED", "Could not locate 'Buy It Now' or 'Add to Cart' button.")
            else:
                logger.info("Found Buy It Now button. Initiating checkout...")
                await buy_button.click()

            # Wait for checkout redirect
            await page.wait_for_load_state("domcontentloaded", timeout=25000)
            await asyncio.sleep(2.0)

            # Check if login prompt appeared
            if "signin" in page.url.lower() or "login" in page.url.lower():
                await page.screenshot(path=screenshot_path)
                return (
                    "TIER_2_AUTO_BUY",
                    "FAILED",
                    "Session cookie expired; browser was redirected to login. Refresh cookies in BROWSER_USER_DATA_DIR."
                )

            # Capture checkout page state
            await page.screenshot(path=screenshot_path)

            if settings.BUY_DRY_RUN:
                logger.success(f"[DRY RUN] Reached checkout page safely. Saved proof screenshot: {screenshot_path}")
                return ("TIER_2_AUTO_BUY", "SIMULATED", f"Dry run completed. Proof screenshot saved at {screenshot_path}")

            # 3. LIVE PURCHASE MODE (Final Confirmation)
            confirm_selectors = [
                "button[data-test-id='CONFIRM_AND_PAY_BUTTON']",
                "button:has-text('Confirm and pay')",
                "button:has-text('Place order')",
                "#confirm_order_button"
            ]

            confirm_button = None
            for sel in confirm_selectors:
                el = page.locator(sel).first
                if await el.is_visible():
                    confirm_button = el
                    break

            if not confirm_button:
                return ("TIER_2_AUTO_BUY", "FAILED", "Could not locate final 'Confirm and Pay' button on checkout screen.")

            logger.warning(f"EXECUTING REAL ORDER for '{listing.get('title')}' (${total_price:.2f})!")
            await confirm_button.click()
            await page.wait_for_load_state("networkidle", timeout=30000)

            # Check for order confirmation
            confirmation_url = page.url
            confirmation_html = await page.content()
            order_id = "UNKNOWN"

            order_match = re.search(r"order\s*(?:number|id)?[:#\s]*([A-Z0-9\-]+)", confirmation_html, re.IGNORECASE)
            if order_match:
                order_id = order_match.group(1)

            self.daily_purchase_count += 1
            self.daily_spent_usd += total_price

            success_screenshot = os.path.join("./data/screenshots", f"order_{order_id}.png")
            await page.screenshot(path=success_screenshot)
            logger.success(f"Order placed successfully! Order ID: {order_id}. Daily total: ${self.daily_spent_usd:.2f}")

            return ("TIER_2_AUTO_BUY", "SUCCESS", f"Order Placed! ID: {order_id}")

        except PlaywrightError as p_err:
            logger.error(f"Playwright error during checkout: {p_err}")
            await page.screenshot(path=screenshot_path)
            return ("TIER_2_AUTO_BUY", "FAILED", f"Browser automation error: {str(p_err)[:200]}")
        except Exception as exc:
            logger.error(f"Unexpected error during checkout: {exc}")
            return ("TIER_2_AUTO_BUY", "FAILED", f"Unexpected checkout error: {str(exc)[:200]}")
        finally:
            await page.close()
