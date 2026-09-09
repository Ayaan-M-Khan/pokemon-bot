import asyncio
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

        # Target eBay search result cards
        listings = soup.select(".s-item__wrapper, li.s-item")

        for el in listings:
            try:
                # 1. Title
                title_el = el.select_one(".s-item__title, .s-item__title span")
                if not title_el:
                    continue
                title = title_el.get_text(strip=True)
                if not title or "Shop on eBay" in title:
                    continue

                # 2. URL & Listing ID
                link_el = el.select_one("a.s-item__link")
                if not link_el or not link_el.get("href"):
                    continue
                url = link_el["href"].split("?")[0]  # Clean tracking params

                id_match = re.search(r"/itm/(?:.*?/)?(\d+)", url)
                if not id_match:
                    continue
                listing_id = id_match.group(1)

                # 3. Item Price
                price_el = el.select_one(".s-item__price")
                if not price_el:
                    continue
                raw_price = price_el.get_text(strip=True)
                price_match = re.search(r"[\$£€](\d+(?:\.\d{2})?)", raw_price.replace(",", ""))
                if not price_match:
                    continue
                price = float(price_match.group(1))

                # 4. Shipping Cost
                shipping = 0.0
                shipping_el = el.select_one(".s-item__shipping, .s-item__freeXDays")
                if shipping_el:
                    raw_shipping = shipping_el.get_text(strip=True).lower()
                    if "free" not in raw_shipping:
                        ship_match = re.search(r"[\$£€](\d+(?:\.\d{2})?)", raw_shipping.replace(",", ""))
                        if ship_match:
                            shipping = float(ship_match.group(1))

                # 5. Seller & Feedback
                seller_name = "Unknown"
                feedback_pct = 100.0
                feedback_count = 0

                seller_el = el.select_one(".s-item__seller-info-text, .s-item__seller-info")
                if seller_el:
                    seller_text = seller_el.get_text(strip=True)
                    # Format: "seller_name (1234) 99.4%"
                    m = re.search(r"([a-zA-Z0-9_\-]+)\s*\(([0-9,]+)\)\s*([0-9\.]+)%", seller_text)
                    if m:
                        seller_name = m.group(1)
                        feedback_count = int(m.group(2).replace(",", ""))
                        feedback_pct = float(m.group(3))

                # 6. Thumbnail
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
        """
        Evaluates a listing against a CardTarget.
        
        Returns:
            Tuple[is_match, reason]
        """
        title_lower = listing["title"].lower()

        # 1. Target Name Must Be Present
        if target.name.lower() not in title_lower:
            return False, f"Title does not contain '{target.name}'"

        # 2. Target Set Name (if specified)
        if target.set_name and target.set_name.lower() not in title_lower:
            return False, f"Title does not contain set '{target.set_name}'"

        # 3. Excluded Keywords (proxy, digital, fake, etc.)
        for exc in target.excluded_keywords:
            if exc.lower() in title_lower:
                return False, f"Title contains disqualified keyword: '{exc}'"

        # 4. Condition Validation (if condition keywords provided)
        if target.condition_keywords:
            matched_condition = any(cond.lower() in title_lower for cond in target.condition_keywords)
            # If no condition matched directly in title, check if graded or standard NM
            if not matched_condition:
                return False, f"Listing condition does not match allowed criteria: {target.condition_keywords}"

        # 5. Total Price Threshold (Item + Shipping)
        total_price = listing["total_price"]
        if total_price > target.max_price:
            return False, f"Total price ${total_price:.2f} exceeds max threshold of ${target.max_price:.2f}"

        # 6. Seller Feedback Thresholds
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
        """Fetches search page with stealth headers and randomized User-Agent."""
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
        """Executes a single check across all configured queries and targets."""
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

            # Deduplication check
            if self.dedup.is_seen(listing_id):
                continue

            # Record seen item immediately to prevent duplicate alerts
            self.dedup.mark_seen(
                listing_id=listing_id,
                platform=item["platform"],
                title=item["title"],
                price=item["price"],
                shipping=item["shipping"]
            )

            # Evaluate against active targets
            for target in self.targets:
                if not target.enabled:
                    continue

                is_match, reason = CardMatcher.evaluate(item, target)
                if is_match:
                    logger.success(
                        f"🎯 MATCH FOUND! '{item['title']}' | Price: ${item['total_price']:.2f} | "
                        f"Seller: {item['seller_name']} ({item['seller_feedback_percent']}%)"
                    )
                    # Push match to action queue for immediate Tier 1 alert & Tier 2 buy
                    await self.action_queue.put((item, target))
                    break
                else:
                    logger.trace(f"Rejected '{item['title'][:40]}...': {reason}")

    async def run(self):
        """Continuous polling loop with random jitter and periodic cleanup."""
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

                # Randomized jitter sleep between requests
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
