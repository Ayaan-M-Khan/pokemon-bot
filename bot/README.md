# PokeBot: 24/7 Headless Pokémon Card Inventory Monitor & Sniper

A high-performance, asynchronous monitoring and automated purchasing engine built for 24/7 operation on headless Linux VPS servers and Docker containers.

---

## 🚀 Architecture Overview

```
                          ┌──────────────────────────┐
                          │   Async Poller Loop      │
                          │ (Ebay/TCGplayer Parsers) │
                          └─────────────┬────────────┘
                                        │ New Listings
                                        ▼
                          ┌──────────────────────────┐
                          │   SQLite Deduplication   │
                          │ (Seen Listing ID + TTL)  │
                          └─────────────┬────────────┘
                                        │ Unique Items
                                        ▼
                          ┌──────────────────────────┐
                          │   Card Target Matcher    │
                          │ (Price + Ship, Condition,│
                          │  Seller Feedback %)      │
                          └─────────────┬────────────┘
                                        │ Match Confirmed
                                        ▼
                           Async Queue (Producer/Consumer)
                                        │
                 ┌──────────────────────┴──────────────────────┐
                 ▼                                             ▼
       [ Tier 1: Instant Alert ]                    [ Tier 2: Action Buyer ]
    • Discord Webhook Embeds                    • Persistent Chromium Context
    • Telegram Photo Alerts                     • Stealth Scripts & Evasion
    • Direct Links & Price Breakdown            • Buy-It-Now / Add-to-Cart Flow
                                                • Dry-Run or Real Order Execution
```

---

## 📦 File Structure

| File | Purpose |
|---|---|
| `config.py` | Pydantic Settings schema loading typed configurations from `.env` |
| `monitor.py` | Asynchronous poller, HTML parser, SQLite deduplicator, and match evaluator |
| `buyer.py` | Playwright persistent browser context, anti-bot stealth, and checkout engine |
| `notifier.py` | Discord and Telegram webhook dispatcher with retry backoff |
| `main.py` | Application orchestrator, queue consumer, signal handlers (`SIGINT`/`SIGTERM`) |
| `session_login_helper.py` | One-time interactive utility to authenticate and export cookies to `./browser_data` |
| `Dockerfile` | Ubuntu Jammy + Playwright Chromium container definition |
| `docker-compose.yml` | Production deployment compose file with volume persistence & health limits |

---

## 🛠️ Step 1: Exporting Browser Session Cookies (No 2FA Interruptions)

Headless automation on sites like eBay or TCGplayer requires persistent session authentication so you are not blocked by 2FA challenges on checkout.

### Method A: One-Time Local Login (Recommended)
1. Run `python session_login_helper.py` on your desktop machine (Mac, Windows, or Linux with desktop UI).
2. A clean Chromium browser window opens to eBay's login screen.
3. Sign in to your account normally, enter any SMS/2FA codes, and save your default payment method.
4. Press `ENTER` in your terminal. All cookies, tokens, and storage state are saved to `./browser_data/`.
5. Copy the `./browser_data/` folder to your remote Linux VPS:
   ```bash
   scp -r ./browser_data user@your-vps-ip:/opt/pokebot/
   ```

### Method B: Cookie Extension Export
1. Install an extension like *Cookie-Editor* or *EditThisCookie* on your everyday Chrome/Firefox browser.
2. Navigate to `ebay.com`, ensure you are logged in.
3. Export cookies in JSON format.
4. Convert to Playwright format and place in `browser_data/storage_state.json`.

---

## 🐳 Step 2: Deployment via Docker Compose (Recommended for 24/7 VPS)

### 1. Clone & Configure
```bash
# On your Linux VPS (Ubuntu 22.04 / Debian 12 / AlmaLinux)
git clone <your-repo> /opt/pokebot
cd /opt/pokebot

# Create your environment configuration
cp .env.example .env
nano .env  # Add your Discord Webhook, Target Rules, and limits
```

### 2. Launch Background Container
```bash
# Build and start container in detached mode
docker compose up -d --build

# Monitor live structured logs
docker compose logs -f pokebot
```

### 3. Container Management
```bash
# Check running status & memory usage
docker compose ps
docker stats pokebot-sniper

# Restart or stop
docker compose restart
docker compose down
```

---

## 💻 Step 3: Native VPS Deployment (Systemd Service)

If you prefer running directly on a Linux VPS without Docker:

### 1. Install System Dependencies & Python 3.11+
```bash
sudo apt update && sudo apt install -y python3 python3-pip python3-venv git

cd /opt/pokebot
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
playwright install --with-deps chromium
```

### 2. Configure Systemd Daemon
Create `/etc/systemd/system/pokebot.service`:
```ini
[Unit]
Description=PokeBot 24/7 Inventory Monitor & Purchaser
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/pokebot
ExecStart=/opt/pokebot/venv/bin/python main.py
Restart=always
RestartSec=10
EnvironmentFile=/opt/pokebot/.env
StandardOutput=append:/opt/pokebot/logs/systemd_stdout.log
StandardError=append:/opt/pokebot/logs/systemd_stderr.log

[Install]
WantedBy=multi-user.target
```

### 3. Enable and Start
```bash
sudo systemctl daemon-reload
sudo systemctl enable pokebot
sudo systemctl start pokebot
sudo systemctl status pokebot
```

---

## 🛡️ Anti-Bot Stealth & Reliability Guarantees

1. **Randomized Jitter Sleep:** The poller sleeps between `POLL_INTERVAL_MIN` (e.g., 10s) and `POLL_INTERVAL_MAX` (e.g., 22s) with uniform random distribution to prevent cyclic detection.
2. **User-Agent & Header Rotation:** Rotates standard desktop user agents and realistic HTTP headers (`Accept-Language`, `DNT`, `Sec-Ch-Ua`).
3. **Playwright Stealth Scripts:** Strips `navigator.webdriver`, mocks `window.chrome`, mimics realistic plugin lists, and randomizes viewport dimensions.
4. **Circuit Breakers:**
   - `ENABLE_AUTO_BUY=false`: Defaults to alert-only mode.
   - `BUY_DRY_RUN=true`: Tests checkout up to the final confirmation button and captures a screenshot proof without spending funds.
   - `MAX_DAILY_PURCHASES` & `TOTAL_BUDGET_CAP_USD`: Enforces hard spending ceilings per 24 hours.
5. **Exponential Backoff:** If rate-limited (HTTP 429 or 403), the engine automatically backs off with exponential delay before resuming requests.
