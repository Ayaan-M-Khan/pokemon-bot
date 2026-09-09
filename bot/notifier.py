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

    async def run_command_listener(self, bot_state_ref: Dict[str, Any], db_ref: Any, ws_ref: Any):
        """
        Two-way Telegram command polling listener for mobile remote control.
        Supports commands:
          /status  - Check bot health, spend, and queue metrics
          /pause   - Pause search poller
          /resume  - Resume search poller
          /kill    - EMERGENCY KILLSWITCH: Halt all auto-buy actions immediately
          /reset   - Reset killswitch
          /targets - List active target cards
        """
        if not settings.TELEGRAM_BOT_TOKEN or not settings.TELEGRAM_CHAT_ID:
            logger.info("Telegram remote control disabled (no token or chat ID).")
            return

        logger.info("Starting Telegram two-way mobile command listener...")
        session = await self._get_session()
        last_update_id = 0
        base_url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}"

        while True:
            try:
                poll_url = f"{base_url}/getUpdates?offset={last_update_id + 1}&timeout=20"
                async with session.get(poll_url, timeout=25) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        updates = data.get("result", [])
                        for update in updates:
                            last_update_id = max(last_update_id, update.get("update_id", 0))
                            message = update.get("message", {})
                            chat_id = str(message.get("chat", {}).get("id"))
                            text = (message.get("text") or "").strip()

                            # Only respond to authorized chat ID
                            if chat_id != str(settings.TELEGRAM_CHAT_ID):
                                continue

                            reply_text = ""

                            if text == "/status":
                                spent, count, _ = await db_ref.get_today_spent_and_count()
                                status_str = bot_state_ref.get("status", "ONLINE")
                                reply_text = (
                                    f"🤖 <b>PokeBot System Status</b>\n"
                                    f"• Status: <code>{status_str}</code>\n"
                                    f"• Spent Today: <b>${spent:.2f}</b>\n"
                                    f"• Purchases Today: <b>{count}</b>\n"
                                    f"• Killswitch: <b>{'ENGAGED' if bot_state_ref.get('killswitch_engaged') else 'SAFE'}</b>\n"
                                    f"• Paused: <b>{'YES' if bot_state_ref.get('is_paused') else 'NO'}</b>"
                                )

                            elif text == "/pause":
                                bot_state_ref["is_paused"] = True
                                bot_state_ref["status"] = "PAUSED"
                                await db_ref.set_setting("is_paused", "true")
                                if ws_ref:
                                    await ws_ref.emit_event(
                                        "STATUS_CHANGE", "POLLER", "warning", "Bot paused via Telegram remote command."
                                    )
                                reply_text = "⏸️ <b>Monitoring paused.</b> Send /resume to restart polling."

                            elif text == "/resume":
                                if bot_state_ref.get("killswitch_engaged"):
                                    reply_text = "⚠️ <b>Killswitch is engaged!</b> Send /reset first."
                                else:
                                    bot_state_ref["is_paused"] = False
                                    bot_state_ref["status"] = "ONLINE"
                                    await db_ref.set_setting("is_paused", "false")
                                    if ws_ref:
                                        await ws_ref.emit_event(
                                            "STATUS_CHANGE", "POLLER", "success", "Bot resumed via Telegram remote command."
                                        )
                                    reply_text = "▶️ <b>Monitoring resumed!</b> Poller active."

                            elif text == "/kill":
                                bot_state_ref["killswitch_engaged"] = True
                                bot_state_ref["is_paused"] = True
                                bot_state_ref["status"] = "KILLSWITCH_ENGAGED"
                                await db_ref.set_setting("enable_auto_buy", "false")
                                await db_ref.set_setting("is_killed", "true")
                                await db_ref.set_setting("is_paused", "true")
                                if ws_ref:
                                    await ws_ref.emit_event(
                                        "KILLSWITCH_ENGAGED", "TIER_2_BUY", "error", "EMERGENCY KILLSWITCH triggered via Telegram!"
                                    )
                                reply_text = "🚨 <b>EMERGENCY KILLSWITCH ENGAGED!</b> Auto-buy disabled and polling frozen."

                            elif text == "/reset":
                                bot_state_ref["killswitch_engaged"] = False
                                bot_state_ref["is_paused"] = False
                                bot_state_ref["status"] = "ONLINE"
                                await db_ref.set_setting("is_killed", "false")
                                await db_ref.set_setting("is_paused", "false")
                                if ws_ref:
                                    await ws_ref.emit_event(
                                        "STATUS_CHANGE", "POLLER", "info", "Killswitch reset via Telegram."
                                    )
                                reply_text = "✅ <b>Killswitch reset.</b> System restored to normal operation."

                            elif text == "/targets":
                                targets = await db_ref.get_all_targets()
                                lines = ["🎯 <b>Active Target Watchlist:</b>"]
                                for t in targets:
                                    status_icon = "🟢" if t.enabled else "⚪"
                                    lines.append(f"{status_icon} <b>{t.name}</b> (Max: ${t.max_price:.2f})")
                                reply_text = "\n".join(lines)

                            if reply_text:
                                send_url = f"{base_url}/sendMessage"
                                await session.post(send_url, json={
                                    "chat_id": chat_id,
                                    "text": reply_text,
                                    "parse_mode": "HTML"
                                })

            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.debug(f"Telegram polling loop glitch: {exc}")
                await asyncio.sleep(4.0)

