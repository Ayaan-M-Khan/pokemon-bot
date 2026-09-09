# Oracle Cloud Infrastructure (OCI) Deployment & Firewall Guide

This guide walks you through deploying **PokeBot** 24/7 inside Docker on an Oracle Cloud Infrastructure (OCI) Compute Instance and properly configuring network firewalls (both OCI VCN Ingress Rules and host Linux `iptables`) to open **Port 8000** for remote dashboard management and real-time WebSocket telemetry.

---

## 1. Prerequisites & Recommended OCI Instance

Oracle Cloud provides an Always Free Tier that is ideal for continuous 24/7 headless bot execution:
- **Instance Shape:** `VM.Standard.A1.Flex` (Ampere ARM64) with 2-4 OCPUs and 12-24 GB RAM, or `VM.Standard.E2.1.Micro` (AMD64) with 1 OCPU and 1 GB RAM.
- **Operating System:** Ubuntu 22.04 LTS or Oracle Linux 9.
- **Assign Public IPv4 Address:** Ensure your compute instance has a public IP address enabled.

---

## 2. Oracle Cloud Console Firewall (VCN Security List)

By default, an OCI Virtual Cloud Network (VCN) blocks all incoming traffic except SSH (Port 22). You must add an Ingress Rule for Port 8000 (FastAPI API & WebSocket) and Port 3000 (React Dashboard, if hosted on the same instance).

### Step-by-Step OCI Console Configuration:
1. Log in to the [Oracle Cloud Console](https://cloud.oracle.com).
2. Open the navigation menu (top-left hamburger icon) &rarr; **Networking** &rarr; **Virtual Cloud Networks**.
3. Select your active Compartment and click on your instance's **Virtual Cloud Network (VCN)**.
4. Under the **Resources** menu on the left, click **Security Lists**.
5. Click on **Default Security List for &lt;your-vcn-name&gt;**.
6. Click the **Add Ingress Rules** button and configure the following rule:
   - **Source Type:** `CIDR`
   - **Source CIDR:** `0.0.0.0/0` (or your specific personal IP for strict security)
   - **IP Protocol:** `TCP`
   - **Source Port Range:** `All` (leave blank)
   - **Destination Port Range:** `8000` *(Add `, 3000` if you also wish to serve the web UI externally)*
   - **Description:** `PokeBot FastAPI REST & WebSocket Telemetry Bridge`
7. Click **Add Ingress Rules**.

*(Note: If your instance is associated with a Network Security Group (NSG), add an identical TCP ingress rule on port 8000 to the NSG).*

---

## 3. Host OS Linux Firewall Configuration (`iptables` & `ufw`)

> ⚠️ **CRITICAL OCI GOTCHA:** Oracle Cloud default images for Ubuntu and Oracle Linux enforce OS-level `iptables` rules that drop incoming packets on all ports other than 22, **even after you open the port in the OCI Web Console!**

### For Ubuntu 20.04 / 22.04 LTS:

SSH into your OCI instance:
```bash
ssh -i /path/to/your_key.key ubuntu@<YOUR_OCI_PUBLIC_IP>
```

Insert ACCEPT rules into the `INPUT` chain before the default reject rule (rule 6):
```bash
# Insert rule for Port 8000 (FastAPI REST & WebSocket)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 8000 -j ACCEPT

# (Optional) Insert rule for Port 3000 (React UI)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 3000 -j ACCEPT

# Install iptables-persistent to ensure rules persist across instance reboots
sudo apt-get update && sudo apt-get install -y iptables-persistent
sudo netfilter-persistent save
sudo netfilter-persistent reload
```

#### If using UFW (Uncomplicated Firewall):
If your Ubuntu instance manages rules via `ufw`:
```bash
sudo ufw allow 8000/tcp comment 'PokeBot REST API and WebSocket'
sudo ufw allow 3000/tcp comment 'PokeBot React Dashboard'
sudo ufw reload
sudo ufw status verbose
```

---

### For Oracle Linux / RHEL 8/9 (`firewalld`):

```bash
# Add port 8000 to the public zone permanently
sudo firewall-cmd --zone=public --permanent --add-port=8000/tcp
sudo firewall-cmd --zone=public --permanent --add-port=3000/tcp

# Reload firewalld to apply changes
sudo firewall-cmd --reload

# Verify open ports
sudo firewall-cmd --list-ports
```

---

## 4. Deploying the Container with Docker Compose

1. Clone or copy your repository to `/opt/pokebot`:
```bash
sudo mkdir -p /opt/pokebot
sudo chown -R $USER:$USER /opt/pokebot
cd /opt/pokebot
```

2. Create your `.env` configuration file with your secret `BOT_API_KEY`:
```bash
cat << 'EOF' > .env
# Authentication & Security
BOT_API_KEY=my_secure_random_api_token_here_12345

# Polling & Scraper
SEARCH_QUERY=Pokemon Card Charizard Holo
POLL_INTERVAL_MIN=12.0
POLL_INTERVAL_MAX=24.0

# Safety Guardrails
ENABLE_AUTO_BUY=false
BUY_DRY_RUN=true
MAX_DAILY_PURCHASES=2
TOTAL_BUDGET_CAP_USD=400.0

# Optional Webhooks
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=

# Playwright & Storage
HEADLESS_BROWSER=true
BROWSER_SLOW_MO=100
SQLITE_DB_PATH=./data/seen_listings.db
EOF
```

3. Launch the container in detached mode:
```bash
docker compose up -d --build
```

4. Verify that the service is running and listening:
```bash
# Check container logs
docker compose logs -f pokebot

# Verify port 8000 binding
sudo ss -tulpn | grep 8000
```

---

## 5. Connecting from the Web Dashboard

1. Open your PokeBot React Dashboard in your browser.
2. Click **Connect OCI Host** in the top navigation bar.
3. In the modal:
   - Set **OCI Compute Instance API Host** to: `http://<YOUR_OCI_PUBLIC_IP>:8000`
   - Set **Secret BOT_API_KEY** to: `my_secure_random_api_token_here_12345` (matching your `.env`)
4. Click **Test Connection**. You should receive:
   ```
   Connection Verified (latency ~35ms)
   Container status: ONLINE | 2h 15m uptime | 0.0% CPU | 185 MB RAM
   ```
5. Click **Save & Connect**. The dashboard will now stream live telemetry directly from your OCI container!
