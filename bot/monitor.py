import asyncio
import os
import random
import re
import urllib.parse
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
import aiohttp
from bs4 import BeautifulSoup
from loguru import logger
from config import settings
from db import db_manager, WatchlistItem
from pricing import pricing_service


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

                # 2. Item Link & ID extraction
                link_el = el.select_one("a.s-item__link")
                if not link_el or not link_el.get("href"):
                    continue
                raw_url = link_el["href"]
                url = raw_url.split("?")[0]  # Strip tracking query params

                # Extract unique eBay item ID (typically 12 digits)
                match = re.search(r"/itm/(\d+)", url) or re.search(r"(\d{10,14})", url)
                listing_id = match.group(1) if match else url

                # 3. Price parsing
                price_el = el.select_one(".s-item__price")
                if not price_el:
                    continue
                price_text = price_el.get_text(strip=True)
                # Ignore range prices like "$10.00 to $20.00"
                if "to" in price_text:
                    continue
                clean_price = re.sub(r"[^\d.]", "", price_text)
                if not clean_price:
                    continue
                price = float(clean_price)

                # 4. Shipping parsing
                shipping_el = el.select_one(".s-item__shipping, .s-item__logisticsCost")
                shipping = 0.0
                if shipping_el:
                    ship_text = shipping_el.get_text(strip=True).lower()
                    if "free" not in ship_text:
                        clean_ship = re.sub(r"[^\d.]", "", ship_text)
                        if clean_ship:
                            try:
                                shipping = float(clean_ship)
                            except ValueError:
                                shipping = 0.0

                total_price = round(price + shipping, 2)

                # 5. Image Thumbnail
                img_el = el.select_one(".s-item__image-img, img")
                image_url = ""
                if img_el:
                    image_url = img_el.get("src") or img_el.get("data-src") or ""

                # 6. Seller Feedback & Rating
                seller_info_el = el.select_one(".s-item__seller-info-text")
                seller_name = "Unknown"
                feedback_percent = 99.0  # Default neutral
                feedback_count = 50

                if seller_info_el:
                    info_text = seller_info_el.get_text(strip=True)
                    # Format e.g., "seller_user (1240) 99.4%"
                    seller_parts = info_text.split()
                    if seller_parts:
                        seller_name = seller_parts[0]
                    fb_count_match = re.search(r"\((\d+)\)", info_text)
                    if fb_count_match:
                        feedback_count = int(fb_count_match.group(1))
                    fb_pct_match = re.search(r"([\d.]+)%", info_text)
                    if fb_pct_match:
                        feedback_percent = float(fb_pct_match.group(1))

                items.append({
                    "id": listing_id,
                    "platform": EbayParser.PLATFORM,
                    "title": title,
                    "price": price,
                    "shipping": shipping,
                    "total_price": total_price,
                    "url": url,
                    "image_url": image_url,
                    "seller_name": seller_name,
                    "seller_feedback_percent": feedback_percent,
                    "seller_feedback_count": feedback_count,
                    "timestamp": datetime.utcnow().isoformat(),
                })
            except Exception as e:
                logger.trace(f"Failed parsing single listing element: {e}")
                continue

        return items


class CardMatcher:
    """Validates scraped card listings against target criteria and conditions."""

    @staticmethod
    def evaluate(listing: Dict[str, Any], target: Any) -> Tuple[bool, str]:
        """
        Evaluates a listing against a target rule (WatchlistItem or CardTarget).
        """
        title_lower = listing["title"].lower()

        # 1. Target Name Must Be Present
        if target.name.lower() not in title_lower:
            return False, f"Title does not contain card name '{target.name}'"

        # 2. Target Set Name (if specified)
        if target.set_name and target.set_name.lower() not in title_lower:
            return False, f"Title does not contain set '{target.set_name}'"

        # 3. Excluded Keywords (proxy, digital, fake, etc.)
        excluded = target.excluded_keywords if hasattr(target, "excluded_keywords") else []
        for exc in excluded:
            if exc.lower() in title_lower:
                return False, f"Disqualified by excluded keyword: '{exc}'"

        # 4. Condition Validation
        conditions = target.condition_keywords if hasattr(target, "condition_keywords") else []
        if conditions:
            matched_condition = any(cond.lower() in title_lower for cond in conditions)
            if not matched_condition:
                return False, f"Condition does not match allowed criteria: {conditions}"

        # 5. Total Price Threshold
        total_price = listing["total_price"]
        if total_price > target.max_price:
            return False, f"Price ${total_price:.2f} exceeds threshold ${target.max_price:.2f}"

        # 6. Seller Feedback Thresholds
        if listing["seller_feedback_percent"] < target.min_seller_feedback_percent:
            return False, f"Seller feedback {listing['seller_feedback_percent']}% below minimum {target.min_seller_feedback_percent}%"

        if listing["seller_feedback_count"] < target.min_seller_feedback_count:
            return False, f"Seller feedback count {listing['seller_feedback_count']} below required {target.min_seller_feedback_count}"

        return True, "All criteria satisfied"


class InventoryMonitor:
    """Continuous 24/7 asynchronous monitor orchestrator with dynamic database targets & telemetry."""

    def __init__(self, action_queue: asyncio.Queue, ws_manager=None, bot_state_ref=None):
        self.action_queue = action_queue
        self.ws_manager = ws_manager
        self.bot_state = bot_state_ref
        self.running = False
        self.session: Optional[aiohttp.ClientSession] = None

    async def _get_http_session(self) -> aiohttp.ClientSession:
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=settings.REQUEST_TIMEOUT)
            )
        return self.session

    async def emit_ws(self, event_type: str, stage: str, status: str, message: str, data: Optional[Dict[str, Any]] = None):
        if self.ws_manager:
            await self.ws_manager.emit_event(event_type, stage, status, message, data)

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
                        await self.emit_ws("RATE_LIMITED", "POLLER", "warning", f"Rate limited [{resp.status}]. Sleeping {backoff:.1f}s...")
                        await asyncio.sleep(backoff)
                    else:
                        logger.warning(f"HTTP response error {resp.status} on {url}")
            except Exception as e:
                logger.error(f"Network error during search polling (attempt {attempt+1}): {e}")
                await asyncio.sleep(2.0 * (attempt + 1))

        return None

    async def poll_cycle(self):
        """Executes a single check across active database targets with arbitrage evaluation."""
        if self.bot_state and (self.bot_state.get("is_paused") or self.bot_state.get("killswitch_engaged")):
            logger.debug("Monitor is paused or killswitch engaged. Skipping poll cycle.")
            return

        # Fetch dynamic settings and targets from database
        query = await db_manager.get_setting("search_query", settings.SEARCH_QUERY)
        active_targets = await db_manager.get_active_targets()
        await db_manager.update_last_scan_time()
        if self.bot_state:
            self.bot_state["last_poll_time"] = datetime.utcnow().isoformat()

        if not active_targets:
            logger.debug("No active targets configured in database. Poller idle.")
            return

        search_url = EbayParser.build_search_url(query)
        logger.debug(f"Polling inventory: '{query}' across {len(active_targets)} active targets.")

        await self.emit_ws(
            "POLL_CYCLE_START",
            "POLLER",
            "info",
            f"Scanning listings for '{query}' ({len(active_targets)} targets active)..."
        )

        html = await self.fetch_search_page(search_url)
        if not html:
            logger.warning("Empty response received. Skipping cycle.")
            return

        listings = EbayParser.parse_html(html)
        logger.debug(f"Scraped {len(listings)} active listings.")

        seen_count = 0
        match_count = 0

        for item in listings:
            listing_id = item["id"]

            # Deduplication check via async SQLite
            is_already_seen = await db_manager.is_seen(listing_id)
            if is_already_seen:
                seen_count += 1
                continue

            # Record seen item immediately
            await db_manager.mark_seen(
                listing_id=listing_id,
                platform=item["platform"],
                title=item["title"],
                price=item["price"],
                shipping=item["shipping"]
            )

            # Evaluate against active targets
            for target in active_targets:
                is_match, reason = CardMatcher.evaluate(item, target)
                if not is_match:
                    continue

                # Target matched! Now evaluate market price and arbitrage discount
                min_discount = getattr(target, "min_market_discount_percent", 15.0)
                arbitrage = await pricing_service.evaluate_arbitrage(
                    listing_title=item["title"],
                    total_price=item["total_price"],
                    set_name=target.set_name,
                    min_discount_percent=min_discount
                )

                item["market_price"] = arbitrage["marketPrice"]
                item["discount_percent"] = arbitrage["discountPercent"]
                item["arbitrage_rating"] = arbitrage["arbitrageRating"]

                # Check if listing passes the market discount threshold
                if not arbitrage["isBelowMarket"]:
                    logger.info(
                        f"Target rule matched for '{item['title']}' but discount {arbitrage['discountPercent']}% "
                        f"did not satisfy minimum {min_discount}% under market (${arbitrage['marketPrice']:.2f})."
                    )
                    await self.emit_ws(
                        "DISCOUNT_FILTERED",
                        "ARBITRAGE",
                        "warning",
                        f"Listing '${item['total_price']:.2f}' passed keyword match but discount ({arbitrage['discountPercent']}%) is below target threshold ({min_discount}%).",
                        data={"listing": item, "target": target.to_dict(), "arbitrage": arbitrage}
                    )
                    continue

                # Fully validated match!
                match_count += 1
                logger.success(
                    f"🎯 SNIPE OPPORTUNITY FOUND! '{item['title']}' | Price: ${item['total_price']:.2f} | "
                    f"Market: ${arbitrage['marketPrice']:.2f} ({arbitrage['discountPercent']}% OFF) | "
                    f"Seller: {item['seller_name']} ({item['seller_feedback_percent']}%)"
                )

                await self.emit_ws(
                    "MATCH_FOUND",
                    "EVALUATION",
                    "success",
                    f"Snipe detected: '{item['title']}' for ${item['total_price']:.2f} ({arbitrage['discountPercent']}% under market).",
                    data={"listing": item, "target": target.to_dict(), "arbitrage": arbitrage}
                )

                # Push match to action queue for immediate Tier 1 alert & Tier 2 buy
                await self.action_queue.put((item, target))
                break

        await self.emit_ws(
            "POLL_CYCLE_COMPLETE",
            "POLLER",
            "info",
            f"Poll cycle complete: {len(listings)} processed, {seen_count} deduplicated, {match_count} snipes triggered."
        )

    async def run(self):
        """Continuous polling loop with random jitter and periodic cleanup."""
        self.running = True
        query = await db_manager.get_setting("search_query", settings.SEARCH_QUERY)
        logger.info(f"Starting inventory monitor loop for query: '{query}'")

        cycle_count = 0
        while self.running:
            try:
                await self.poll_cycle()

                cycle_count += 1
                if cycle_count % 50 == 0:
                    purged = await db_manager.purge_seen_records(days_ttl=7)
                    if purged > 0:
                        logger.debug(f"Purged {purged} expired deduplication records from DB.")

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
