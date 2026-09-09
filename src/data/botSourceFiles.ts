import { BotSourceFile } from '../types';

export const BOT_SOURCE_FILES: BotSourceFile[] = [
  {
    name: 'config.py',
    path: 'config.py',
    language: 'python',
    description: 'Pydantic Settings configuration schema loading typed .env variables, card target rules, and thresholds.',
    content: `import json
import os
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class CardTarget(BaseModel):
    """Specific card search rule and safety filter."""
    name: str = Field(..., description="Target card name (e.g., 'Charizard 4/102')")
    set_name: Optional[str] = Field(None, description="Optional set name (e.g., 'Base Set')")
    condition_keywords: List[str] = Field(
        default=["NM", "Near Mint", "Mint", "PSA", "CGC", "BGS"],
        description="Allowed conditions or grading keywords"
    )
    excluded_keywords: List[str] = Field(
        default=["digital", "code card", "custom", "proxy", "replica", "damaged", "hp", "heavy play"],
        description="Keywords that instantly disqualify a listing"
    )
    max_price: float = Field(..., description="Maximum total price in USD including estimated shipping")
    min_seller_feedback_percent: float = Field(default=98.0, description="Minimum seller positive feedback percentage")
    min_seller_feedback_count: int = Field(default=25, description="Minimum total ratings count")
    enabled: bool = Field(default=True, description="Enable or disable this specific rule")


class Settings(BaseSettings):
    """Production application settings loaded from environment variables."""
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore"
    )

    # Search & Polling
    SEARCH_QUERY: str = Field(default="Pokemon Card Charizard Holo", description="Primary search term for web scraper")
    POLL_INTERVAL_MIN: float = Field(default=12.0, description="Minimum polling sleep interval in seconds")
    POLL_INTERVAL_MAX: float = Field(default=24.0, description="Maximum polling sleep interval in seconds (jitter)")
    REQUEST_TIMEOUT: int = Field(default=15, description="HTTP request timeout in seconds")
    MAX_RETRIES: int = Field(default=4, description="Maximum consecutive retries on network/rate-limit error")

    # Purchase & Safety Limits
    ENABLE_AUTO_BUY: bool = Field(default=False, description="Master safety switch. When False, only alerts are sent.")
    BUY_DRY_RUN: bool = Field(default=True, description="If True, tests checkout flow up to final confirmation button.")
    MAX_DAILY_PURCHASES: int = Field(default=2, description="Safety circuit breaker: maximum orders per 24 hours")
    TOTAL_BUDGET_CAP_USD: float = Field(default=300.0, description="Cumulative daily spending cap")

    # Webhooks & Alerts
    DISCORD_WEBHOOK_URL: Optional[str] = Field(default=None, description="Discord channel webhook URL")
    TELEGRAM_BOT_TOKEN: Optional[str] = Field(default=None, description="Telegram Bot API token")
    TELEGRAM_CHAT_ID: Optional[str] = Field(default=None, description="Telegram target chat/channel ID")

    # Headless Browser & Stealth
    BROWSER_USER_DATA_DIR: str = Field(default="./browser_data", description="Path to persistent browser profile storage")
    HEADLESS_BROWSER: bool = Field(default=True, description="Run browser in headless mode")
    BROWSER_SLOW_MO: int = Field(default=100, description="Delay between browser actions in ms (stealth pacing)")
    PROXY_SERVER: Optional[str] = Field(default=None, description="Optional residential proxy (e.g., http://user:pass@host:port)")

    # Data Persistence
    SQLITE_DB_PATH: str = Field(default="./data/seen_listings.db", description="SQLite database location for deduplication")
    LOG_LEVEL: str = Field(default="INFO", description="Logging level: DEBUG, INFO, WARNING, ERROR")
    LOG_FILE_PATH: str = Field(default="./logs/bot.log", description="Log file destination")

    # Target Rules (Loaded as JSON string or built-in list)
    RAW_TARGET_CARDS: Optional[str] = Field(
        default=None,
        description="JSON string representation of List[CardTarget]"
    )

    # Common Desktop User Agents for Rotation
    USER_AGENTS: List[str] = Field(
        default=[
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
        ]
    )

    def get_targets(self) -> List[CardTarget]:
        """Parse RAW_TARGET_CARDS or return default sample rules."""
        if self.RAW_TARGET_CARDS:
            try:
                data = json.loads(self.RAW_TARGET_CARDS)
                return [CardTarget(**item) for item in data]
            except Exception:
                pass
        
        return [
            CardTarget(
                name="Charizard",
                set_name="Base Set",
                condition_keywords=["NM", "Near Mint", "PSA", "Mint"],
                excluded_keywords=["proxy", "digital", "damaged", "replica", "reprint unofficial"],
                max_price=175.0,
                min_seller_feedback_percent=98.0,
                min_seller_feedback_count=30,
                enabled=True,
            ),
            CardTarget(
                name="Umbreon VMAX",
                set_name="Evolving Skies",
                condition_keywords=["NM", "Near Mint", "Pack Fresh"],
                excluded_keywords=["jumbo", "oversized", "digital"],
                max_price=450.0,
                min_seller_feedback_percent=99.0,
                min_seller_feedback_count=50,
                enabled=True,
            ),
        ]


settings = Settings()
`
  },
  {
    name: 'monitor.py',
    path: 'monitor.py',
    language: 'python',
    description: 'Async polling loop, eBay HTML parsing, SQLite persistent deduplication with TTL cleanup, and target evaluation.',
    content: `import asyncio
import os
import random
import re
import sqlite3
import urllib.parse
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
import aiohttp
from bs4 import BeautifulSoup
from loguru import logger
from config import CardTarget, settings


class SQLiteDeduplicator:
    """Manages persistent deduplication of seen listings with TTL automatic cleanup."""

    def __init__(self, db_path: str = settings.SQLITE_DB_PATH):
        self.db_path = db_path
        os.makedirs(os.path.dirname(self.db_path) or ".", exist_ok=True)
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        return sqlite3.connect(self.db_path, timeout=10.0)

    def _init_db(self):
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS seen_listings (
                    listing_id TEXT PRIMARY KEY,
                    platform TEXT NOT NULL,
                    title TEXT,
                    price REAL,
                    shipping REAL,
                    first_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_seen_timestamp 
                ON seen_listings(first_seen_at)
            """)
            conn.commit()

    def is_seen(self, listing_id: str) -> bool:
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1 FROM seen_listings WHERE listing_id = ?", (listing_id,))
            return cursor.fetchone() is not None

    def mark_seen(self, listing_id: str, platform: str, title: str, price: float, shipping: float):
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT OR IGNORE INTO seen_listings (listing_id, platform, title, price, shipping, first_seen_at)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (listing_id, platform, title, price, shipping, datetime.utcnow().isoformat()))
            conn.commit()

    def purge_expired_records(self, days_ttl: int = 7):
        """Purges listings older than TTL to maintain lean database size."""
        cutoff = (datetime.utcnow() - timedelta(days=days_ttl)).isoformat()
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM seen_listings WHERE first_seen_at < ?", (cutoff,))
            deleted = cursor.rowcount
            conn.commit()
            if deleted > 0:
                logger.debug(f"Purged {deleted} expired deduplication records from SQLite.")


class EbayParser:
    """Extracts structured Pokémon card listing data from eBay search result HTML."""

    PLATFORM = "ebay"

    @staticmethod
    def build_search_url(query: str) -> str:
        encoded_query = urllib.parse.quote_plus(query)
        # _sop=10: Newly Listed first; LH_BIN=1: Buy It Now only; _ipg=60: 60 items per page
        return f"https://www.ebay.com/sch/i.html?_nkw={encoded_query}&_sop=10&LH_BIN=1&_ipg=60"

    @staticmethod
    def parse_html(html_content: str) -> List[Dict[str, Any]]:
        soup = BeautifulSoup(html_content, "html.parser")
        items = []

        listings = soup.select(".s-item__wrapper, li.s-item")

        for el in listings:
            try:
                title_el = el.select_one(".s-item__title, .s-item__title span")
                if not title_el:
                    continue
                title = title_el.get_text(strip=True)
                if not title or "Shop on eBay" in title:
                    continue

                link_el = el.select_one("a.s-item__link")
                if not link_el or not link_el.get("href"):
                    continue
                url = link_el["href"].split("?")[0]

                id_match = re.search(r"/itm/(?:.*?/)?(\d+)", url)
                if not id_match:
                    continue
                listing_id = id_match.group(1)

                price_el = el.select_one(".s-item__price")
                if not price_el:
                    continue
                raw_price = price_el.get_text(strip=True)
                price_match = re.search(r"[\\$£€](\\d+(?:\\.\\d{2})?)", raw_price.replace(",", ""))
                if not price_match:
                    continue
                price = float(price_match.group(1))

                shipping = 0.0
                shipping_el = el.select_one(".s-item__shipping, .s-item__freeXDays")
                if shipping_el:
                    raw_shipping = shipping_el.get_text(strip=True).lower()
                    if "free" not in raw_shipping:
                        ship_match = re.search(r"[\\$£€](\\d+(?:\\.\\d{2})?)", raw_shipping.replace(",", ""))
                        if ship_match:
                            shipping = float(ship_match.group(1))

                seller_name = "Unknown"
                feedback_pct = 100.0
                feedback_count = 0

                seller_el = el.select_one(".s-item__seller-info-text, .s-item__seller-info")
                if seller_el:
                    seller_text = seller_el.get_text(strip=True)
                    m = re.search(r"([a-zA-Z0-9_\\-]+)\\s*\\(([0-9,]+)\\)\\s*([0-9\\.]+)%", seller_text)
                    if m:
                        seller_name = m.group(1)
                        feedback_count = int(m.group(2).replace(",", ""))
                        feedback_pct = float(m.group(3))

                img_el = el.select_one(".s-item__image-img, img")
                image_url = None
                if img_el:
                    image_url = img_el.get("src") or img_el.get("data-src")

                items.append({
                    "id": listing_id,
                    "platform": "ebay",
                    "title": title,
                    "price": price,
                    "shipping": shipping,
                    "total_price": round(price + shipping, 2),
                    "seller_name": seller_name,
                    "seller_feedback_percent": feedback_pct,
                    "seller_feedback_count": feedback_count,
                    "url": url,
                    "image_url": image_url,
                })
            except Exception as e:
                logger.debug(f"Error parsing item block: {e}")
                continue

        return items


class CardMatcher:
    """Validates scraped card listings against strict buyer criteria."""

    @staticmethod
    def evaluate(listing: Dict[str, Any], target: CardTarget) -> Tuple[bool, str]:
        title_lower = listing["title"].lower()

        if target.name.lower() not in title_lower:
            return False, f"Title does not contain '{target.name}'"

        if target.set_name and target.set_name.lower() not in title_lower:
            return False, f"Title does not contain set '{target.set_name}'"

        for exc in target.excluded_keywords:
            if exc.lower() in title_lower:
                return False, f"Title contains disqualified keyword: '{exc}'"

        if target.condition_keywords:
            matched_condition = any(cond.lower() in title_lower for cond in target.condition_keywords)
            if not matched_condition:
                return False, f"Listing condition does not match allowed criteria: {target.condition_keywords}"

        total_price = listing["total_price"]
        if total_price > target.max_price:
            return False, f"Total price \${total_price:.2f} exceeds max threshold of \${target.max_price:.2f}"

        if listing["seller_feedback_percent"] < target.min_seller_feedback_percent:
            return False, f"Seller feedback {listing['seller_feedback_percent']}% below minimum {target.min_seller_feedback_percent}%"

        if listing["seller_feedback_count"] < target.min_seller_feedback_count:
            return False, f"Seller feedback count {listing['seller_feedback_count']} below required {target.min_seller_feedback_count}"

        return True, "All criteria satisfied"


class InventoryMonitor:
    """Continuous 24/7 asynchronous monitor orchestrator."""

    def __init__(self, action_queue: asyncio.Queue):
        self.action_queue = action_queue
        self.dedup = SQLiteDeduplicator()
        self.running = False
        self.session: Optional[aiohttp.ClientSession] = None
        self.targets: List[CardTarget] = settings.get_targets()

    async def _get_http_session(self) -> aiohttp.ClientSession:
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=settings.REQUEST_TIMEOUT)
            )
        return self.session

    async def fetch_search_page(self, url: str) -> Optional[str]:
        session = await self._get_http_session()
        headers = {
            "User-Agent": random.choice(settings.USER_AGENTS),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Accept-Encoding": "gzip, deflate, br",
            "DNT": "1",
            "Connection": "keep-alive",
            "Upgrade-Insecure-Requests": "1",
        }

        for attempt in range(settings.MAX_RETRIES):
            try:
                async with session.get(url, headers=headers) as resp:
                    if resp.status == 200:
                        return await resp.text()
                    elif resp.status in (429, 403):
                        backoff = (2 ** attempt) + random.uniform(1.0, 3.0)
                        logger.warning(f"Rate limited [{resp.status}]. Backing off for {backoff:.1f}s...")
                        await asyncio.sleep(backoff)
                    else:
                        logger.warning(f"HTTP response error {resp.status} on {url}")
            except Exception as e:
                logger.error(f"Network error during search polling (attempt {attempt+1}): {e}")
                await asyncio.sleep(2.0 * (attempt + 1))

        return None

    async def poll_cycle(self):
        search_url = EbayParser.build_search_url(settings.SEARCH_QUERY)
        logger.debug(f"Polling inventory: {settings.SEARCH_QUERY}")

        html = await self.fetch_search_page(search_url)
        if not html:
            logger.warning("Empty response received. Skipping cycle.")
            return

        listings = EbayParser.parse_html(html)
        logger.debug(f"Scraped {len(listings)} active listings.")

        for item in listings:
            listing_id = item["id"]

            if self.dedup.is_seen(listing_id):
                continue

            self.dedup.mark_seen(
                listing_id=listing_id,
                platform=item["platform"],
                title=item["title"],
                price=item["price"],
                shipping=item["shipping"]
            )

            for target in self.targets:
                if not target.enabled:
                    continue

                is_match, reason = CardMatcher.evaluate(item, target)
                if is_match:
                    logger.success(
                        f"🎯 MATCH FOUND! '{item['title']}' | Price: \${item['total_price']:.2f} | "
                        f"Seller: {item['seller_name']} ({item['seller_feedback_percent']}%)"
                    )
                    await self.action_queue.put((item, target))
                    break

    async def run(self):
        self.running = True
        logger.info(f"Starting inventory monitor loop for query: '{settings.SEARCH_QUERY}'")
        logger.info(f"Tracking {len(self.targets)} active card purchase targets.")

        cycle_count = 0
        while self.running:
            try:
                await self.poll_cycle()

                cycle_count += 1
                if cycle_count % 50 == 0:
                    self.dedup.purge_expired_records(days_ttl=7)

                jitter_sleep = random.uniform(settings.POLL_INTERVAL_MIN, settings.POLL_INTERVAL_MAX)
                logger.debug(f"Sleeping for {jitter_sleep:.1f} seconds...")
                await asyncio.sleep(jitter_sleep)

            except asyncio.CancelledError:
                logger.info("Monitor loop received cancellation request.")
                break
            except Exception as exc:
                logger.error(f"Unhandled error in monitor loop: {exc}")
                await asyncio.sleep(5.0)

        if self.session and not self.session.closed:
            await self.session.close()

    def stop(self):
        self.running = False
`
  },
  {
    name: 'buyer.py',
    path: 'buyer.py',
    language: 'python',
    description: 'Playwright async automation, persistent session profile (no 2FA), stealth script injection, dry-run simulation, and live checkout execution.',
    content: `import asyncio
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
        stealth_js = """
        () => {
            Object.defineProperty(navigator, 'webdriver', {
                get: () => undefined
            });

            window.chrome = {
                runtime: {},
                loadTimes: function() {},
                csi: function() {},
                app: {}
            };

            Object.defineProperty(navigator, 'plugins', {
                get: () => [1, 2, 3, 4, 5]
            });

            Object.defineProperty(navigator, 'languages', {
                get: () => ['en-US', 'en']
            });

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
        self._reset_daily_limits_if_new_day()

        total_price = listing.get("price", 0.0) + listing.get("shipping", 0.0)

        if not settings.ENABLE_AUTO_BUY:
            return ("TIER_1_ALERT", "NOTIFICATION_ONLY", None)

        if self.daily_purchase_count >= settings.MAX_DAILY_PURCHASES:
            err = f"Daily purchase limit reached ({self.daily_purchase_count}/{settings.MAX_DAILY_PURCHASES})."
            logger.warning(err)
            return ("TIER_1_ALERT", "LIMIT_REACHED", err)

        if (self.daily_spent_usd + total_price) > settings.TOTAL_BUDGET_CAP_USD:
            err = f"Daily budget cap exceeded. Current: \${self.daily_spent_usd:.2f} + Item: \${total_price:.2f} > Cap: \${settings.TOTAL_BUDGET_CAP_USD:.2f}"
            logger.warning(err)
            return ("TIER_1_ALERT", "BUDGET_EXCEEDED", err)

        if self.context is None:
            await self.initialize()

        page = await self.context.new_page()
        await PlaywrightStealthHelper.inject_stealth_scripts(page)

        screenshot_name = f"checkout_{listing.get('id', 'unknown')}_{int(datetime.utcnow().timestamp())}.png"
        screenshot_path = os.path.join("./data/screenshots", screenshot_name)

        try:
            logger.info(f"Navigating to listing: {listing.get('url')}")
            await page.goto(listing.get("url"), timeout=30000, wait_until="domcontentloaded")
            await asyncio.sleep(random.uniform(1.2, 2.4))

            page_content = await page.content()
            if "This listing has ended" in page_content or "out of stock" in page_content.lower():
                await page.screenshot(path=screenshot_path)
                return ("TIER_2_AUTO_BUY", "FAILED", "Listing ended or sold before checkout could begin.")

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

            await page.wait_for_load_state("domcontentloaded", timeout=25000)
            await asyncio.sleep(2.0)

            if "signin" in page.url.lower() or "login" in page.url.lower():
                await page.screenshot(path=screenshot_path)
                return (
                    "TIER_2_AUTO_BUY",
                    "FAILED",
                    "Session cookie expired; browser was redirected to login. Refresh cookies in BROWSER_USER_DATA_DIR."
                )

            await page.screenshot(path=screenshot_path)

            if settings.BUY_DRY_RUN:
                logger.success(f"[DRY RUN] Reached checkout page safely. Saved proof screenshot: {screenshot_path}")
                return ("TIER_2_AUTO_BUY", "SIMULATED", f"Dry run completed. Proof screenshot saved at {screenshot_path}")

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

            logger.warning(f"EXECUTING REAL ORDER for '{listing.get('title')}' (\${total_price:.2f})!")
            await confirm_button.click()
            await page.wait_for_load_state("networkidle", timeout=30000)

            confirmation_html = await page.content()
            order_id = "UNKNOWN"

            order_match = re.search(r"order\\s*(?:number|id)?[:#\\s]*([A-Z0-9\\-]+)", confirmation_html, re.IGNORECASE)
            if order_match:
                order_id = order_match.group(1)

            self.daily_purchase_count += 1
            self.daily_spent_usd += total_price

            success_screenshot = os.path.join("./data/screenshots", f"order_{order_id}.png")
            await page.screenshot(path=success_screenshot)
            logger.success(f"Order placed successfully! Order ID: {order_id}. Daily total: \${self.daily_spent_usd:.2f}")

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
`
  },
  {
    name: 'notifier.py',
    path: 'notifier.py',
    language: 'python',
    description: 'Tier-1 and Tier-2 Webhook dispatcher sending rich Discord Embeds and Telegram Photo alerts with rate-limit retry backoff.',
    content: `import asyncio
from datetime import datetime
from typing import Any, Dict, Optional
import aiohttp
from loguru import logger
from config import settings


class Notifier:
    """Dispatches real-time alerts via Discord and Telegram."""

    def __init__(self):
        self.session: Optional[aiohttp.ClientSession] = None

    async def _get_session(self) -> aiohttp.ClientSession:
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=settings.REQUEST_TIMEOUT)
            )
        return self.session

    async def close(self):
        if self.session and not self.session.closed:
            await self.session.close()

    async def send_match_alert(
        self,
        listing: Dict[str, Any],
        matched_target: Any,
        tier: str = "TIER_1_ALERT",
        execution_status: str = "NOTIFICATION_ONLY",
        error_message: Optional[str] = None
    ) -> bool:
        tasks = []
        if settings.DISCORD_WEBHOOK_URL:
            tasks.append(self._send_discord(listing, matched_target, tier, execution_status, error_message))
        if settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID:
            tasks.append(self._send_telegram(listing, matched_target, tier, execution_status, error_message))

        if not tasks:
            logger.warning("No notification webhooks configured. Listing match logged to console only.")
            return False

        results = await asyncio.gather(*tasks, return_exceptions=True)
        return any(res is True for res in results if not isinstance(res, Exception))

    async def _send_discord(
        self,
        listing: Dict[str, Any],
        matched_target: Any,
        tier: str,
        execution_status: str,
        error_message: Optional[str] = None
    ) -> bool:
        session = await self._get_session()
        
        color = 0x5865F2
        if execution_status == "SUCCESS":
            color = 0x57F287
        elif execution_status == "SIMULATED":
            color = 0xFEE75C
        elif execution_status == "FAILED":
            color = 0xED4245

        total_price = listing.get("price", 0.0) + listing.get("shipping", 0.0)
        
        embed = {
            "title": f"⚡ Pokémon Match: {listing.get('title', 'Unknown Item')[:240]}",
            "url": listing.get("url", "https://ebay.com"),
            "color": color,
            "description": f"**Target Match:** {matched_target.name} (Max Threshold: \${matched_target.max_price:.2f})",
            "fields": [
                {
                    "name": "💰 Item Price",
                    "value": f"\${listing.get('price', 0.0):.2f}",
                    "inline": True
                },
                {
                    "name": "📦 Shipping",
                    "value": f"\${listing.get('shipping', 0.0):.2f}" if listing.get("shipping") else "Free",
                    "inline": True
                },
                {
                    "name": "💳 Total Cost",
                    "value": f"**\${total_price:.2f}**",
                    "inline": True
                },
                {
                    "name": "🏪 Seller",
                    "value": f"{listing.get('seller_name', 'Unknown')}",
                    "inline": True
                },
                {
                    "name": "⭐ Rating",
                    "value": f"{listing.get('seller_feedback_percent', 0.0):.1f}% ({listing.get('seller_feedback_count', 0)} ratings)",
                    "inline": True
                },
                {
                    "name": "🤖 Execution State",
                    "value": f"\`{tier}\` → **{execution_status}**",
                    "inline": True
                }
            ],
            "footer": {
                "text": "PokeBot 24/7 Inventory Sniper • Headless Automation Engine"
            },
            "timestamp": datetime.utcnow().isoformat()
        }

        if listing.get("image_url"):
            embed["thumbnail"] = {"url": listing["image_url"]}

        if error_message:
            embed["fields"].append({
                "name": "⚠️ Purchase Diagnostics",
                "value": f"\`\`\`{error_message[:400]}\`\`\`",
                "inline": False
            })

        payload = {
            "username": "PokeBot Restock Sniper",
            "avatar_url": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png",
            "embeds": [embed]
        }

        for attempt in range(settings.MAX_RETRIES):
            try:
                async with session.post(settings.DISCORD_WEBHOOK_URL, json=payload) as resp:
                    if resp.status in (200, 204):
                        logger.success("Discord alert dispatched successfully.")
                        return True
                    elif resp.status == 429:
                        data = await resp.json()
                        retry_after = data.get("retry_after", 2.0)
                        logger.warning(f"Discord rate limited. Sleeping {retry_after}s...")
                        await asyncio.sleep(retry_after)
                    else:
                        text = await resp.text()
                        logger.error(f"Discord webhook error [{resp.status}]: {text}")
                        return False
            except Exception as exc:
                logger.error(f"Network error delivering Discord webhook (attempt {attempt+1}): {exc}")
                await asyncio.sleep(1.5 * (attempt + 1))

        return False

    async def _send_telegram(
        self,
        listing: Dict[str, Any],
        matched_target: Any,
        tier: str,
        execution_status: str,
        error_message: Optional[str] = None
    ) -> bool:
        session = await self._get_session()
        total_price = listing.get("price", 0.0) + listing.get("shipping", 0.0)
        
        text = (
            f"⚡ <b>Pokémon Card Alert!</b>\\n\\n"
            f"<b>Item:</b> <a href='{listing.get('url')}'>{listing.get('title', 'Unknown Item')}</a>\\n"
            f"<b>Target:</b> {matched_target.name}\\n"
            f"<b>Price:</b> \${listing.get('price', 0.0):.2f} + \${listing.get('shipping', 0.0):.2f} shipping = <b>\${total_price:.2f}</b>\\n"
            f"<b>Seller:</b> {listing.get('seller_name', 'Unknown')} ({listing.get('seller_feedback_percent', 0.0):.1f}%)\\n"
            f"<b>Status:</b> <code>{tier}</code> | <b>{execution_status}</b>\\n"
        )
        if error_message:
            text += f"\\n⚠️ <i>Error: {error_message[:200]}</i>"

        url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendPhoto"
        data = {
            "chat_id": settings.TELEGRAM_CHAT_ID,
            "caption": text,
            "parse_mode": "HTML",
            "photo": listing.get("image_url", "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png")
        }

        try:
            async with session.post(url, json=data) as resp:
                return resp.status == 200
        except Exception as exc:
            logger.error(f"Error sending Telegram notification: {exc}")
            return False
`
  },
  {
    name: 'main.py',
    path: 'main.py',
    language: 'python',
    description: 'System orchestrator, queue consumer, signal handlers (SIGINT, SIGTERM), and loguru structured logging with rotation.',
    content: `import asyncio
import os
import signal
import sys
from loguru import logger
from config import settings
from monitor import InventoryMonitor
from buyer import CardBuyer
from notifier import Notifier


def setup_logging():
    logger.remove()

    logger.add(
        sys.stdout,
        format="<green>{time:YYYY-MM-DD HH:mm:ss.SSS}</green> | <level>{level: <8}</level> | <cyan>{name}</cyan>:<cyan>{line}</cyan> - <level>{message}</level>",
        level=settings.LOG_LEVEL,
        colorize=True,
    )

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
    logger.info("Started action consumer worker.")
    while True:
        try:
            listing, target = await queue.get()
            logger.info(f"Processing matched listing from queue: '{listing['title']}' (\${listing['total_price']:.2f})")

            # Tier 1: Fast alert
            await notifier.send_match_alert(
                listing=listing,
                matched_target=target,
                tier="TIER_1_ALERT",
                execution_status="DISCOVERED"
            )

            # Tier 2: Automated checkout execution / dry-run simulation
            if settings.ENABLE_AUTO_BUY:
                logger.info(f"Auto-buy enabled! Proceeding to Tier 2 checkout for {listing['id']}...")
                tier, status, err_msg = await buyer.process_purchase(listing, target)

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
    setup_logging()
    logger.info("=" * 60)
    logger.info("POKEBOT 24/7 INVENTORY MONITOR & AUTOMATED PURCHASER")
    logger.info(f"Search Query: '{settings.SEARCH_QUERY}'")
    logger.info(f"Auto-Buy: {'ENABLED' if settings.ENABLE_AUTO_BUY else 'DISABLED (Safety Alert Mode)'}")
    logger.info(f"Dry Run: {'YES (Will not click final pay)' if settings.BUY_DRY_RUN else 'LIVE PURCHASE ARMED'}")
    logger.info(f"Daily Purchase Limit: {settings.MAX_DAILY_PURCHASES} items / \${settings.TOTAL_BUDGET_CAP_USD:.2f} max")
    logger.info("=" * 60)

    action_queue = asyncio.Queue()
    notifier = Notifier()
    buyer = CardBuyer()
    monitor = InventoryMonitor(action_queue=action_queue)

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

    consumer_task = asyncio.create_task(action_consumer(action_queue, buyer, notifier))
    monitor_task = asyncio.create_task(monitor.run())

    try:
        await stop_event.wait()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Shutdown initiated by keyboard interrupt.")
    finally:
        logger.info("Cancelling background tasks...")
        monitor_task.cancel()
        consumer_task.cancel()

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
`
  },
  {
    name: 'session_login_helper.py',
    path: 'session_login_helper.py',
    language: 'python',
    description: 'One-time interactive desktop utility to sign in, bypass 2FA once, and preserve session cookies into ./browser_data.',
    content: `"""
PokeBot Session Login & Cookie Preservation Helper
--------------------------------------------------
Run this script ONCE on your local desktop machine or headed environment.
It will open a real Chromium browser window connected to \`./browser_data\`.
You can safely log in to your eBay/TCGplayer account, complete any SMS or 2FA challenge,
and close the browser. All authenticated session cookies and localStorage
tokens will be permanently preserved in \`./browser_data/\`.
"""

import asyncio
import os
from playwright.async_api import async_playwright

USER_DATA_DIR = os.path.abspath("./browser_data")


async def launch_login_session():
    print("=" * 70)
    print("POKEBOT ONE-TIME AUTHENTICATED SESSION SETUP")
    print(f"Target Directory: {USER_DATA_DIR}")
    print("=" * 70)
    print("\\n1. Launching visible Chromium browser...")
    print("2. Please log into your eBay/TCGplayer account in the opened window.")
    print("3. Complete 2FA and ensure your shipping/payment details are saved.")
    print("4. When you are fully logged in, return to this terminal and press ENTER.\\n")

    os.makedirs(USER_DATA_DIR, exist_ok=True)

    async with async_playwright() as p:
        context = await p.chromium.launch_persistent_context(
            user_data_dir=USER_DATA_DIR,
            headless=False,
            viewport={"width": 1280, "height": 800},
            args=[
                "--disable-blink-features=AutomationControlled",
                "--start-maximized"
            ]
        )

        page = await context.new_page()
        print("Navigating to eBay login portal...")
        await page.goto("https://signin.ebay.com/signin/", wait_until="domcontentloaded")

        input("\\n>>> Once you have successfully logged in, press ENTER here to save & exit... ")

        print("\\nSaving session cookies and browser storage state...")
        await context.storage_state(path=os.path.join(USER_DATA_DIR, "storage_state.json"))
        await context.close()

    print("\\n[SUCCESS] Session credentials and tokens safely preserved in './browser_data'!")
    print("You can now transfer this folder to your VPS or run 'python main.py' headlessly.\\n")


if __name__ == "__main__":
    asyncio.run(launch_login_session())
`
  },
  {
    name: 'Dockerfile',
    path: 'Dockerfile',
    language: 'dockerfile',
    description: 'Production container image based on mcr.microsoft.com/playwright/python:v1.44.0-jammy with all OS browser libraries pre-configured.',
    content: `# Production Dockerfile for 24/7 Headless Browser Automation
FROM mcr.microsoft.com/playwright/python:v1.44.0-jammy

ENV PYTHONUNBUFFERED=1 \\
    PYTHONDONTWRITEBYTECODE=1 \\
    DEBIAN_FRONTEND=noninteractive

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

RUN playwright install chromium

COPY . .

RUN mkdir -p /app/data /app/data/screenshots /app/logs /app/browser_data

CMD ["python", "main.py"]
`
  },
  {
    name: 'docker-compose.yml',
    path: 'docker-compose.yml',
    language: 'yaml',
    description: 'Docker Compose orchestration file with restart: unless-stopped, persistent cookie volumes, log rotation, and memory limits.',
    content: `version: '3.8'

services:
  pokebot:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: pokebot-sniper
    restart: unless-stopped
    env_file:
      - .env
    environment:
      - PYTHONUNBUFFERED=1
    volumes:
      - ./browser_data:/app/browser_data
      - ./data:/app/data
      - ./logs:/app/logs
    deploy:
      resources:
        limits:
          cpus: '1.5'
          memory: 1500M
        reservations:
          memory: 512M
    shm_size: '1gb'
    logging:
      driver: "json-file"
      options:
        max-size: "20m"
        max-file: "5"
`
  },
  {
    name: 'requirements.txt',
    path: 'requirements.txt',
    language: 'plaintext',
    description: 'Python package dependencies pin list including playwright, aiohttp, pydantic, loguru, and beautifulsoup4.',
    content: `playwright>=1.44.0
aiohttp>=3.9.5
pydantic>=2.7.1
pydantic-settings>=2.2.1
beautifulsoup4>=4.12.3
loguru>=0.7.2
python-dotenv>=1.0.1
`
  },
  {
    name: '.env.example',
    path: '.env.example',
    language: 'shell',
    description: 'Template environment file declaring all required tokens, search targets, safety caps, and proxy credentials.',
    content: `SEARCH_QUERY="Pokemon Card Charizard Holo"
POLL_INTERVAL_MIN=10.0
POLL_INTERVAL_MAX=22.0
REQUEST_TIMEOUT=15
MAX_RETRIES=4

ENABLE_AUTO_BUY=false
BUY_DRY_RUN=true
MAX_DAILY_PURCHASES=2
TOTAL_BUDGET_CAP_USD=350.00

DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN"
TELEGRAM_BOT_TOKEN="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
TELEGRAM_CHAT_ID="YOUR_TELEGRAM_CHAT_ID"

BROWSER_USER_DATA_DIR="./browser_data"
HEADLESS_BROWSER=true
BROWSER_SLOW_MO=100

SQLITE_DB_PATH="./data/seen_listings.db"
LOG_LEVEL="INFO"
LOG_FILE_PATH="./logs/bot.log"

RAW_TARGET_CARDS='[
  {
    "name": "Charizard",
    "set_name": "Base Set",
    "condition_keywords": ["NM", "Near Mint", "PSA", "Mint", "CGC 8", "CGC 9", "PSA 8", "PSA 9", "PSA 10"],
    "excluded_keywords": ["proxy", "digital", "damaged", "replica", "custom", "reprint", "hp"],
    "max_price": 180.00,
    "min_seller_feedback_percent": 98.0,
    "min_seller_feedback_count": 30,
    "enabled": true
  },
  {
    "name": "Umbreon VMAX",
    "set_name": "Evolving Skies",
    "condition_keywords": ["NM", "Near Mint", "Pack Fresh", "PSA 9", "PSA 10"],
    "excluded_keywords": ["oversized", "jumbo", "digital", "fake", "code"],
    "max_price": 460.00,
    "min_seller_feedback_percent": 99.0,
    "min_seller_feedback_count": 50,
    "enabled": true
  }
]'
`
  },
  {
    name: 'README.md',
    path: 'README.md',
    language: 'markdown',
    description: 'Full documentation covering cookie export workflows, VPS setup, Docker Compose lifecycle, and stealth anti-bot mechanisms.',
    content: `# PokeBot: 24/7 Headless Pokémon Card Inventory Monitor & Sniper

A high-performance, asynchronous monitoring and automated purchasing engine built for 24/7 operation on headless Linux VPS servers and Docker containers.

## 🚀 Key Features
- **Asynchronous Architecture:** Python 3.11 \`asyncio\` + \`aiohttp\` polling with randomized jitter (10s-22s).
- **Persistent Session Profiles:** Uses Playwright persistent context (\`user_data_dir\`) so logged-in cookies persist across runs with zero 2FA prompts.
- **Two-Tier Execution:** Instant Discord/Telegram webhook alert followed by automated Buy-It-Now checkout.
- **Strict Deduplication:** SQLite database tracks seen item IDs with automatic 7-day TTL cleanup.
- **Safety Circuit Breakers:** \`ENABLE_AUTO_BUY=false\` by default, \`BUY_DRY_RUN=true\` mode captures screenshots before confirmation, hard daily spend limits.
`
  }
];
