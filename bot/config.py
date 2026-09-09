import json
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

    # Security & Remote Administration
    BOT_API_KEY: str = Field(
        default="pokebot_secret_key_change_me",
        description="Secret API Key required via X-API-Key header for remote administration"
    )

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
        
        # Default safety target rule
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


# Singleton instance
settings = Settings()
