import asyncio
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
        """
        Sends unified alerts across all configured notification channels.
        
        Args:
            listing: Dictionary containing listing details (title, price, url, image, seller, etc.)
            matched_target: The CardTarget rule that triggered the match
            tier: Execution tier ("TIER_1_ALERT" or "TIER_2_AUTO_BUY")
            execution_status: Purchase/Checkout status ("SUCCESS", "SIMULATED", "FAILED", "NOTIFICATION_ONLY")
            error_message: Optional error message if purchase failed
        """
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
        """Constructs and delivers a rich Discord Embed."""
        session = await self._get_session()
        
        # Determine embed accent color based on execution status
        color = 0x5865F2  # Blurple default
        if execution_status == "SUCCESS":
            color = 0x57F287  # Green
        elif execution_status == "SIMULATED":
            color = 0xFEE75C  # Yellow
        elif execution_status == "FAILED":
            color = 0xED4245  # Red

        total_price = listing.get("price", 0.0) + listing.get("shipping", 0.0)
        
        embed = {
            "title": f"⚡ Pokémon Match: {listing.get('title', 'Unknown Item')[:240]}",
            "url": listing.get("url", "https://ebay.com"),
            "color": color,
            "description": f"**Target Match:** {matched_target.name} (Max Threshold: ${matched_target.max_price:.2f})",
            "fields": [
                {
                    "name": "💰 Item Price",
                    "value": f"${listing.get('price', 0.0):.2f}",
                    "inline": True
                },
                {
                    "name": "📦 Shipping",
                    "value": f"${listing.get('shipping', 0.0):.2f}" if listing.get("shipping") else "Free",
                    "inline": True
                },
                {
                    "name": "💳 Total Cost",
                    "value": f"**${total_price:.2f}**",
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
                    "value": f"`{tier}` → **{execution_status}**",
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
                "value": f"```{error_message[:400]}```",
                "inline": False
            })

        payload = {
            "username": "PokeBot Restock Sniper",
            "avatar_url": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png",
            "embeds": [embed]
        }

        # Handle Discord rate-limiting gracefully (429 Retry-After)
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
        """Constructs and delivers a Telegram bot message with photo caption."""
        session = await self._get_session()
        total_price = listing.get("price", 0.0) + listing.get("shipping", 0.0)
        
        text = (
            f"⚡ <b>Pokémon Card Alert!</b>\n\n"
            f"<b>Item:</b> <a href='{listing.get('url')}'>{listing.get('title', 'Unknown Item')}</a>\n"
            f"<b>Target:</b> {matched_target.name}\n"
            f"<b>Price:</b> ${listing.get('price', 0.0):.2f} + ${listing.get('shipping', 0.0):.2f} shipping = <b>${total_price:.2f}</b>\n"
            f"<b>Seller:</b> {listing.get('seller_name', 'Unknown')} ({listing.get('seller_feedback_percent', 0.0):.1f}%)\n"
            f"<b>Status:</b> <code>{tier}</code> | <b>{execution_status}</b>\n"
        )
        if error_message:
            text += f"\n⚠️ <i>Error: {error_message[:200]}</i>"

        url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendPhoto"
        data = {
            "chat_id": settings.TELEGRAM_CHAT_ID,
            "caption": text,
            "parse_mode": "HTML",
            "photo": listing.get("image_url", "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png")
        }

        try:
            async with session.post(url, json=data) as resp:
                if resp.status == 200:
                    logger.success("Telegram alert dispatched successfully.")
                    return True
                else:
                    # Fallback to plain sendMessage if photo fails
                    fallback_url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
                    fallback_data = {
                        "chat_id": settings.TELEGRAM_CHAT_ID,
                        "text": text,
                        "parse_mode": "HTML",
                        "disable_web_page_preview": False
                    }
                    async with session.post(fallback_url, json=fallback_data) as f_resp:
                        return f_resp.status == 200
        except Exception as exc:
            logger.error(f"Error sending Telegram notification: {exc}")
            return False
