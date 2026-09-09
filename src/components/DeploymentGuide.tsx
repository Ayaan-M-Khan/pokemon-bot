import React, { useState } from 'react';
import { Terminal, Shield, Key, Server, Copy, Check, ExternalLink, HardDrive, Cpu, AlertCircle } from 'lucide-react';

export const DeploymentGuide: React.FC = () => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const copySnippet = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error('Failed to copy text', err);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Overview Banner */}
      <div className="bg-emerald-950 text-white p-6 rounded-xl shadow-xs">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-emerald-800 rounded-lg">
            <Server className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">24/7 Headless Linux VPS Deployment Architecture</h2>
            <p className="text-xs text-emerald-200 mt-0.5">
              Production engineering guide for continuous, unattended execution with zero 2FA challenge interruptions.
            </p>
          </div>
        </div>
      </div>

      {/* Guide Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Step 1: Cookie & Session Setup */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                1
              </span>
              <h3 className="text-sm font-semibold text-slate-900">One-Time Cookie Export (No 2FA Challenges)</h3>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              Automating checkout on a headless VPS requires an authenticated browser session.
              Running our included <code className="text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded font-mono">session_login_helper.py</code> once on your local machine stores your session cookies and tokens in <code className="font-mono text-slate-800">./browser_data</code>.
            </p>

            <div className="p-3 bg-slate-900 rounded-lg font-mono text-xs text-slate-200 relative mb-3">
              <button
                onClick={() => copySnippet('python session_login_helper.py', 1)}
                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy command"
              >
                {copiedIndex === 1 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <code>python session_login_helper.py</code>
            </div>

            <p className="text-[11px] text-slate-500 mb-2">
              Next, copy the generated <code className="font-mono text-slate-800">browser_data/</code> directory directly to your VPS:
            </p>
            <div className="p-3 bg-slate-900 rounded-lg font-mono text-xs text-slate-200 relative">
              <button
                onClick={() => copySnippet('scp -r ./browser_data root@your-vps-ip:/opt/pokebot/', 2)}
                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy command"
              >
                {copiedIndex === 2 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <code>scp -r ./browser_data root@YOUR_VPS_IP:/opt/pokebot/</code>
            </div>
          </div>
        </div>

        {/* Step 2: Docker Compose Deployment */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                2
              </span>
              <h3 className="text-sm font-semibold text-slate-900">Docker Compose VPS Launch (Recommended)</h3>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              The container mounts <code className="font-mono text-slate-800">./browser_data</code> for persistent cookies and uses <code className="font-mono text-slate-800">restart: unless-stopped</code> so it auto-recovers after VPS reboots or network glitches.
            </p>

            <div className="p-3 bg-slate-900 rounded-lg font-mono text-xs text-slate-200 relative mb-3">
              <button
                onClick={() => copySnippet(`cd /opt/pokebot\ncp .env.example .env\ndocker compose up -d --build\ndocker compose logs -f pokebot`, 3)}
                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy commands"
              >
                {copiedIndex === 3 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <pre className="whitespace-pre-wrap">{`cd /opt/pokebot
cp .env.example .env
docker compose up -d --build
docker compose logs -f pokebot`}</pre>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <Cpu className="w-3.5 h-3.5 text-slate-400" />
              <span>Capped at 1.5 CPUs / 1.5 GB RAM to prevent starving host processes.</span>
            </div>
          </div>
        </div>

        {/* Step 3: Native Systemd Service Setup */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                3
              </span>
              <h3 className="text-sm font-semibold text-slate-900">Alternative: Native Linux Systemd Daemon</h3>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              If running directly on Ubuntu 22.04+ without Docker, install Playwright dependencies with <code className="font-mono text-slate-800">playwright install --with-deps chromium</code> and enable the system service:
            </p>

            <div className="p-3 bg-slate-900 rounded-lg font-mono text-xs text-slate-200 relative">
              <button
                onClick={() => copySnippet(`sudo systemctl daemon-reload\nsudo systemctl enable pokebot\nsudo systemctl start pokebot\nsudo systemctl status pokebot`, 4)}
                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy commands"
              >
                {copiedIndex === 4 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <pre className="whitespace-pre-wrap">{`sudo systemctl daemon-reload
sudo systemctl enable pokebot
sudo systemctl start pokebot
sudo systemctl status pokebot`}</pre>
            </div>
          </div>
        </div>

        {/* Step 4: Stealth & Evasion Best Practices */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                4
              </span>
              <h3 className="text-sm font-semibold text-slate-900">Stealth, Jitter & Proxy Hardening</h3>
            </div>
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-start gap-2">
                <Shield className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Randomized Polling Jitter:</strong> Uniform random delays between 10s and 22s ensure request timing mimics human browsing patterns.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Shield className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Fingerprint Masking:</strong> Injects scripts that strip <code className="font-mono text-slate-800">navigator.webdriver</code> and mock <code className="font-mono text-slate-800">window.chrome</code>.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Shield className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Residential Proxy (Optional):</strong> If running on datacenters where eBay might challenge IPs, configure <code className="font-mono text-slate-800">PROXY_SERVER</code> in your <code className="font-mono text-slate-800">.env</code>.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Step 5: Oracle Cloud (OCI) VCN Security List Setup */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                5
              </span>
              <h3 className="text-sm font-semibold text-slate-900">OCI Cloud Firewall (VCN Security List)</h3>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              Oracle Cloud instances sit behind an external Virtual Cloud Network (VCN) firewall. You must add an Ingress Rule for Port 8000 in the OCI Console:
            </p>
            <div className="space-y-1.5 text-xs text-slate-700 mb-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>1. Open <strong>OCI Console</strong> &rarr; <strong>Networking</strong> &rarr; <strong>Virtual Cloud Networks</strong>.</div>
              <div>2. Click your VCN &rarr; <strong>Security Lists</strong> &rarr; <strong>Default Security List</strong>.</div>
              <div>3. Click <strong>Add Ingress Rules</strong>:</div>
              <div className="font-mono text-[11px] bg-white p-2 rounded border border-slate-200 text-slate-800 space-y-0.5">
                <div>Source Type: CIDR</div>
                <div>Source CIDR: 0.0.0.0/0</div>
                <div>IP Protocol: TCP</div>
                <div>Destination Port Range: 8000 (and 3000 if hosting UI)</div>
                <div>Description: PokeBot REST API &amp; WebSocket Feed</div>
              </div>
            </div>
          </div>
        </div>

        {/* Step 6: OCI Linux iptables / ufw Firewall Commands */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                6
              </span>
              <h3 className="text-sm font-semibold text-slate-900">OCI Linux OS Firewall (iptables / netfilter)</h3>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              OCI Ubuntu and Oracle Linux images have strict default OS firewall rules that block incoming traffic even when the VCN is open. Run these commands on your instance:
            </p>

            <div className="p-3 bg-slate-900 rounded-lg font-mono text-xs text-slate-200 relative mb-3">
              <button
                onClick={() => copySnippet(`sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 8000 -j ACCEPT\nsudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 3000 -j ACCEPT\nsudo apt-get update && sudo apt-get install -y iptables-persistent\nsudo netfilter-persistent save\nsudo netfilter-persistent reload`, 5)}
                className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy commands"
              >
                {copiedIndex === 5 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <pre className="whitespace-pre-wrap">{`# Open Port 8000 (FastAPI API/WebSocket) & 3000 (UI)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 8000 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 3000 -j ACCEPT

# Persist rules across VM reboots
sudo apt-get update && sudo apt-get install -y iptables-persistent
sudo netfilter-persistent save
sudo netfilter-persistent reload`}</pre>
            </div>

            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Once configured, your remote dashboard will immediately connect using your OCI Public IP!</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
