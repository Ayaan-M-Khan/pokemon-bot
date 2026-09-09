import React, { useState } from 'react';
import { 
  Server, 
  Key, 
  Shield, 
  ShieldAlert, 
  Terminal, 
  Copy, 
  Check, 
  ExternalLink, 
  Cpu, 
  AlertCircle, 
  Lightbulb, 
  Sparkles, 
  Cloud, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft, 
  Search, 
  HelpCircle, 
  Radio, 
  Lock, 
  Layers, 
  FileCode, 
  RefreshCw, 
  Globe, 
  Zap, 
  CheckSquare, 
  Square,
  ArrowRight
} from 'lucide-react';

interface SetupGuideProps {
  onOpenConnectModal?: () => void;
}

interface StepItem {
  id: string;
  title: string;
  shortTitle: string;
  badge: string;
  description: string;
}

const STEPS: StepItem[] = [
  {
    id: 'step-1',
    title: 'Local Configuration & Secret Keys',
    shortTitle: '1. Local Config & Keys',
    badge: 'Security First',
    description: 'Generate cryptographically strong API tokens, configure purchase guardrails, and set up Discord/Telegram alerts.',
  },
  {
    id: 'step-2',
    title: 'Headless Session Authentication',
    shortTitle: '2. Session Authentication',
    badge: 'Zero 2FA',
    description: 'Perform a one-time browser login on your local workstation to generate authenticated session tokens for headless servers.',
  },
  {
    id: 'step-3',
    title: 'Oracle Cloud (OCI) Firewall & Networking',
    shortTitle: '3. OCI Firewall Setup',
    badge: 'Always Free Tier',
    description: 'Configure OCI Virtual Cloud Network (VCN) Ingress Rules and Linux host iptables to safely expose Port 8000.',
  },
  {
    id: 'step-4',
    title: 'Docker Container Deployment',
    shortTitle: '4. Docker Deployment',
    badge: 'Production 24/7',
    description: 'Provision Docker on Ubuntu, launch the containerized bot, and monitor real-time execution logs.',
  },
  {
    id: 'step-5',
    title: 'Dashboard Pairing & Remote Management',
    shortTitle: '5. Dashboard Pairing',
    badge: 'X-API-Key Auth',
    description: 'Link this web dashboard directly to your remote OCI instance using authenticated REST and WebSocket protocols.',
  },
  {
    id: 'troubleshooting',
    title: 'Troubleshooting, ARM64 & FAQs',
    shortTitle: 'Troubleshooting & FAQs',
    badge: 'Knowledge Base',
    description: 'Solutions for OCI Ampere A1 (ARM64) Playwright dependencies, 401 Unauthorized errors, and anti-bot mitigation.',
  },
];

export const SetupGuide: React.FC<SetupGuideProps> = ({ onOpenConnectModal }) => {
  const [activeStepId, setActiveStepId] = useState<string>('step-1');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({
    'step-1': false,
    'step-2': false,
    'step-3': false,
    'step-4': false,
    'step-5': false,
  });

  // Interactive Key Generator in Step 1
  const [generatedApiKey, setGeneratedApiKey] = useState<string>('');
  const [searchFaq, setSearchFaq] = useState<string>('');

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCodeId(id);
      setTimeout(() => setCopiedCodeId(null), 2000);
    } catch (err) {
      console.error('Failed to copy text', err);
    }
  };

  const handleGenerateKey = () => {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    const hexKey = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
    setGeneratedApiKey(hexKey);
  };

  const toggleStepCompletion = (stepId: string) => {
    setCompletedSteps(prev => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  };

  const completedCount = Object.values(completedSteps).filter(Boolean).length;
  const progressPercent = Math.round((completedCount / 5) * 100);

  const currentStepIndex = STEPS.findIndex(s => s.id === activeStepId);

  // Helper Code Block Component
  const CodeBlock = ({
    code,
    language = 'bash',
    filename,
    id,
  }: {
    code: string;
    language?: string;
    filename?: string;
    id: string;
  }) => (
    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden my-3 shadow-md">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-950/80 border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-emerald-400" />
          <span className="font-mono text-slate-300">{filename || language}</span>
        </div>
        <button
          onClick={() => copyToClipboard(code, id)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer text-[11px] font-medium"
          title="Copy code snippet"
        >
          {copiedCodeId === id ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400 font-semibold">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="p-4 overflow-x-auto">
        <pre className="font-mono text-xs text-slate-200 leading-relaxed whitespace-pre">
          {code}
        </pre>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Top Banner & Progress Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800 relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Server className="w-3.5 h-3.5" />
              <span>Oracle Cloud Infrastructure (OCI) Deployment Guide</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              End-to-End Setup &amp; Production Architecture
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Complete step-by-step engineering walkthrough for running the 24/7 headless PokeBot inside Docker on an Always Free OCI Compute Instance, securely opening Port 8000, and pairing with this dashboard.
            </p>
          </div>

          {/* Interactive Progress Card */}
          <div className="bg-slate-800/80 backdrop-blur-xs border border-slate-700/80 rounded-xl p-4 min-w-[240px] shrink-0">
            <div className="flex items-center justify-between text-xs font-semibold mb-2">
              <span className="text-slate-300">Deployment Progress</span>
              <span className="font-mono text-emerald-400">{completedCount} of 5 Completed</span>
            </div>
            <div className="w-full bg-slate-950 h-2.5 rounded-full overflow-hidden mb-2">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{progressPercent}% Complete</span>
              {progressPercent === 100 ? (
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Ready for Live Sniping!
                </span>
              ) : (
                <span>Follow the steps below</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Container: Stepper Sidebar + Active Step Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Stepper */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-2 sticky top-20">
          <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Setup Stages
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              6 Sections
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            {STEPS.map((step, idx) => {
              const isActive = activeStepId === step.id;
              const isCompleted = completedSteps[step.id];

              return (
                <div
                  key={step.id}
                  className={`group rounded-xl border transition-all duration-150 p-3 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 border-slate-900 text-white shadow-md'
                      : 'bg-slate-50/70 hover:bg-slate-100/90 border-slate-200 text-slate-800'
                  }`}
                  onClick={() => setActiveStepId(step.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (step.id !== 'troubleshooting') {
                            toggleStepCompletion(step.id);
                          }
                        }}
                        className={`p-0.5 rounded transition-colors ${
                          step.id === 'troubleshooting' ? 'invisible' : ''
                        }`}
                        title={isCompleted ? 'Mark as incomplete' : 'Mark as completed'}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Square className={`w-4 h-4 ${isActive ? 'text-slate-500' : 'text-slate-400'}`} />
                        )}
                      </button>

                      <div>
                        <div className="text-xs font-bold flex items-center gap-2">
                          <span className={isActive ? 'text-white' : 'text-slate-900'}>
                            {step.shortTitle}
                          </span>
                        </div>
                        <span
                          className={`inline-block text-[10px] font-medium mt-0.5 ${
                            isActive ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {step.badge}
                        </span>
                      </div>
                    </div>

                    <ChevronRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isActive ? 'text-emerald-400 translate-x-0.5' : 'text-slate-400'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Connection Action in Stepper Footer */}
          {onOpenConnectModal && (
            <div className="pt-3 border-t border-slate-100">
              <button
                onClick={onOpenConnectModal}
                className="w-full py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Key className="w-3.5 h-3.5 text-emerald-600" />
                <span>Pair OCI Host &amp; API Key</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Content Viewport */}
        <div className="lg:col-span-8 space-y-6">
          {/* ================= STEP 1 ================= */}
          {activeStepId === 'step-1' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <span>Step 1 of 5</span>
                  <span>•</span>
                  <span>Credentials &amp; Security</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Local Configuration &amp; Secret Keys
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Before spinning up the bot on Oracle Cloud, configure the local environment with cryptographically sound security tokens and automated budget safety caps.
                </p>
              </div>

              {/* Security Warning Callout */}
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-rose-800">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Security Warning: Never Commit .env or browser_data to Git</span>
                </div>
                <p className="text-[11px] leading-relaxed text-rose-700">
                  Your <code className="font-mono bg-white px-1 py-0.5 rounded text-rose-900 border border-rose-200">.env</code> file contains financial guardrails, webhook tokens, and your administrative <code className="font-mono bg-white px-1 py-0.5 rounded text-rose-900 border border-rose-200">BOT_API_KEY</code>. Ensure your <code className="font-mono bg-white px-1 py-0.5 rounded text-rose-900 border border-rose-200">.gitignore</code> contains <code className="font-mono font-semibold">.env</code> and <code className="font-mono font-semibold">browser_data/</code>.
                </p>
              </div>

              {/* Interactive Key Generator */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Interactive 256-bit API Key Generator</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Generate a cryptographically secure 64-character random token for your <code className="font-mono text-slate-700">BOT_API_KEY</code>.
                    </p>
                  </div>
                  <button
                    onClick={handleGenerateKey}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Generate Key</span>
                  </button>
                </div>

                {generatedApiKey && (
                  <div className="flex items-center gap-2 bg-white p-2.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-800">
                    <span className="truncate flex-1 font-semibold">{generatedApiKey}</span>
                    <button
                      onClick={() => copyToClipboard(generatedApiKey, 'gen-key')}
                      className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      {copiedCodeId === 'gen-key' ? 'Copied!' : 'Copy Key'}
                    </button>
                  </div>
                )}

                <div className="text-[11px] text-slate-500">
                  Or run in your local terminal:
                  <code className="font-mono text-slate-800 bg-white px-1.5 py-0.5 rounded ml-1 border border-slate-200">
                    openssl rand -hex 32
                  </code>
                </div>
              </div>

              {/* .env Configuration Walkthrough */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2">
                  Complete Production <code className="font-mono text-emerald-700">bot/.env</code> Template
                </h3>
                <p className="text-xs text-slate-600 mb-2">
                  Copy this into your <code className="font-mono text-slate-800">/opt/pokebot/.env</code> file on the server. Set <code className="font-mono text-slate-800">BUY_DRY_RUN=true</code> during testing to simulate purchases without spending money:
                </p>

                <CodeBlock
                  id="env-block"
                  filename=".env"
                  language="env"
                  code={`# ==========================================================
# POKEBOT 24/7 CONFIGURATION & SECURITY
# ==========================================================

# 1. Administrative API Security (Required for Dashboard Pairing)
BOT_API_KEY=${generatedApiKey || 'change_me_to_a_secure_random_64_char_hex_key'}

# 2. Polling Loop & Target Query
SEARCH_QUERY=Pokemon Card Charizard Holo
POLL_INTERVAL_MIN=12.0
POLL_INTERVAL_MAX=24.0

# 3. Budget & Safety Guardrails
ENABLE_AUTO_BUY=false
BUY_DRY_RUN=true
MAX_DAILY_PURCHASES=2
TOTAL_BUDGET_CAP_USD=400.0

# 4. Instant Notification Webhooks (Optional)
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/your/webhook/url
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=

# 5. Headless Browser Execution & SQLite DB
HEADLESS_BROWSER=true
BROWSER_SLOW_MO=100
SQLITE_DB_PATH=./data/seen_listings.db
HOST=0.0.0.0
PORT=8000`}
                />
              </div>

              {/* Tip Callout */}
              <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">DevEx Tip: Start with Dry-Run Mode</span>
                  <p className="text-[11px] mt-0.5 text-teal-800">
                    Always deploy your first container with <code className="font-mono text-teal-950 bg-teal-100/80 px-1 rounded">BUY_DRY_RUN=true</code> and <code className="font-mono text-teal-950 bg-teal-100/80 px-1 rounded">ENABLE_AUTO_BUY=false</code>. This allows the Playwright engine to navigate the entire checkout funnel, parse order totals, verify seller feedback, and log to SQLite without triggering actual transactions.
                  </p>
                </div>
              </div>

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={completedSteps['step-1']}
                    onChange={() => toggleStepCompletion('step-1')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                  />
                  <span>Mark Step 1 as completed</span>
                </label>
                <button
                  onClick={() => setActiveStepId('step-2')}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs"
                >
                  <span>Next: Headless Session Auth</span>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 2 ================= */}
          {activeStepId === 'step-2' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <span>Step 2 of 5</span>
                  <span>•</span>
                  <span>Bypassing 2FA &amp; Captchas</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Headless Session Authentication &amp; Cookie Persistence
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Why automated server logins fail and how one-time local cookie generation unlocks unattended 24/7 checkout.
                </p>
              </div>

              {/* Explanation Card */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-emerald-600" />
                  <span>The Problem: 2FA &amp; CAPTCHAs in Headless Environments</span>
                </div>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Online marketplaces (eBay, TCGplayer) instantly detect datacenter IP addresses attempting to submit username/password login forms and present SMS 2FA prompts or interactive CAPTCHAs. Because headless servers cannot complete interactive 2FA, programmatic logins fail.
                </p>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  <strong>The Solution:</strong> You log in <em>once</em> manually on your home computer in a visible browser using our <code className="font-mono text-slate-800 font-bold">session_login_helper.py</code> script. The script exports your authenticated browser state (cookies, local storage, and session tokens) into a folder named <code className="font-mono text-slate-800 font-bold">browser_data/</code>. Then, you simply copy this folder to the cloud server!
                </p>
              </div>

              {/* Sub-step A: Run helper locally */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    A
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Run Session Login Helper on Your Local PC / Mac
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  In your local repository root, launch the helper. A visible Chromium browser window will open:
                </p>
                <CodeBlock
                  id="helper-cmd"
                  language="bash"
                  code={`# 1. Install local dependencies
pip install playwright
playwright install chromium

# 2. Run the helper in visible (headed) mode
python session_login_helper.py`}
                />
                <p className="text-[11px] text-slate-500">
                  Log into your buyer account manually and complete any 2FA challenge. Once you reach the homepage, press <kbd className="px-1.5 py-0.5 bg-slate-200 rounded font-mono text-[10px] text-slate-800">Enter</kbd> in your terminal. The helper will cleanly persist all tokens to <code className="font-mono text-slate-700">./browser_data</code>.
                </p>
              </div>

              {/* Sub-step B: SCP to Cloud Instance */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    B
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Transfer Session Cookies to OCI Instance via Secure Copy (SCP)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Upload the generated folder directly to your OCI Ubuntu VM:
                </p>
                <CodeBlock
                  id="scp-cmd"
                  language="bash"
                  code={`# Replace with your OCI private SSH key path and Public IP
scp -i ~/.ssh/oci_rsa -r ./browser_data ubuntu@<OCI_PUBLIC_IP>:/opt/pokebot/`}
                />
              </div>

              {/* Tip Callout */}
              <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Cookie Lifespans:</span>
                  <p className="text-[11px] mt-0.5 text-teal-800">
                    Modern marketplace sessions remain valid for 30 to 90 days if the bot makes daily authenticated requests. If your logs ever display <code className="font-mono text-teal-950">"Redirected to sign-in page"</code>, simply repeat Step 2 to refresh the tokens.
                  </p>
                </div>
              </div>

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setActiveStepId('step-1')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={completedSteps['step-2']}
                      onChange={() => toggleStepCompletion('step-2')}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Mark Step 2 as completed</span>
                  </label>
                  <button
                    onClick={() => setActiveStepId('step-3')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs"
                  >
                    <span>Next: OCI Firewall Setup</span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 3 ================= */}
          {activeStepId === 'step-3' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <span>Step 3 of 5</span>
                  <span>•</span>
                  <span>Cloud Networking &amp; Ports</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Oracle Cloud (OCI) Instance &amp; Firewall Configuration
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Properly opening Port 8000 in both the OCI Cloud Console (VCN Security List) and the Ubuntu VM OS firewall (<code className="font-mono text-slate-800">iptables</code>).
                </p>
              </div>

              {/* Oracle Free Tier Note */}
              <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-purple-800">
                  <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>Oracle Cloud Always Free Tier Recommendation</span>
                </div>
                <p className="text-[11px] leading-relaxed text-purple-800">
                  OCI offers the industry's most generous free cloud compute: The <strong>VM.Standard.A1.Flex</strong> (Ampere ARM64) provides up to <strong>4 OCPUs and 24 GB of RAM</strong> completely free of charge. Alternatively, the <strong>VM.Standard.E2.1.Micro</strong> (1 OCPU, 1 GB RAM) is also Always Free and easily handles the containerized bot.
                </p>
              </div>

              {/* Sub-step A: OCI Cloud Console VCN */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    A
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Add Ingress Rule in OCI Virtual Cloud Network (VCN) Console
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                  OCI Virtual Cloud Networks block all incoming ports other than 22 by default. Add an Ingress Rule in the web console:
                </p>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-3">
                  <div className="font-semibold text-slate-800">
                    Console Navigation: <strong>Networking &rarr; Virtual Cloud Networks &rarr; Your VCN &rarr; Security Lists &rarr; Default Security List</strong>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                    <div className="bg-white p-2 rounded border border-slate-200">
                      <div className="text-[10px] text-slate-400 uppercase font-sans">Source Type</div>
                      <div className="font-bold text-slate-800">CIDR</div>
                    </div>
                    <div className="bg-white p-2 rounded border border-slate-200">
                      <div className="text-[10px] text-slate-400 uppercase font-sans">Source CIDR</div>
                      <div className="font-bold text-slate-800">0.0.0.0/0</div>
                    </div>
                    <div className="bg-white p-2 rounded border border-slate-200">
                      <div className="text-[10px] text-slate-400 uppercase font-sans">IP Protocol</div>
                      <div className="font-bold text-slate-800">TCP</div>
                    </div>
                    <div className="bg-white p-2 rounded border border-slate-200">
                      <div className="text-[10px] text-slate-400 uppercase font-sans">Destination Port</div>
                      <div className="font-bold text-emerald-700">8000</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sub-step B: Linux Host iptables */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    B
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    The Critical OCI Gotcha: Open Port 8000 in Linux iptables
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-2 leading-relaxed">
                  Oracle's Ubuntu OS images ship with pre-configured <code className="font-mono text-slate-800">iptables</code> rules that drop non-SSH traffic even when the VCN is open! Run these commands on your instance to insert rule 6 and persist across reboots:
                </p>

                <CodeBlock
                  id="iptables-cmd"
                  language="bash"
                  code={`# 1. Insert ACCEPT rule on Port 8000 (FastAPI API & WebSocket)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 8000 -j ACCEPT

# 2. (Optional) Also open Port 3000 if self-hosting the React UI on the same VM
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 3000 -j ACCEPT

# 3. Persist iptables rules across VM reboots
sudo apt-get update && sudo apt-get install -y iptables-persistent
sudo netfilter-persistent save
sudo netfilter-persistent reload`}
                />
              </div>

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setActiveStepId('step-2')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={completedSteps['step-3']}
                      onChange={() => toggleStepCompletion('step-3')}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Mark Step 3 as completed</span>
                  </label>
                  <button
                    onClick={() => setActiveStepId('step-4')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs"
                  >
                    <span>Next: Docker Deployment</span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 4 ================= */}
          {activeStepId === 'step-4' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <span>Step 4 of 5</span>
                  <span>•</span>
                  <span>Container Execution</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Docker Deployment &amp; Continuous Background Execution
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Installing Docker Engine and running PokeBot in detached mode with automated crash recovery.
                </p>
              </div>

              {/* Step A: Install Docker */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    A
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Install Docker Engine &amp; Compose on Ubuntu 22.04 LTS
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Execute the official Docker automated installation script:
                </p>
                <CodeBlock
                  id="install-docker"
                  language="bash"
                  code={`# Install official Docker convenience script
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Add current user to docker group (avoid sudo requirement)
sudo usermod -aG docker $USER
newgrp docker`}
                />
              </div>

              {/* Step B: Launch Bot */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    B
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Launch PokeBot with Docker Compose
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Move into your deployment directory and launch in detached mode (<code className="font-mono text-slate-800">-d</code>):
                </p>
                <CodeBlock
                  id="compose-up"
                  language="bash"
                  code={`cd /opt/pokebot

# Build and start container in detached mode
docker compose up -d --build

# Inspect real-time execution logs
docker compose logs -f pokebot`}
                />
              </div>

              {/* Step C: Verify Health Endpoint */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                    C
                  </span>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Verify Host &amp; Health Telemetry Locally
                  </h3>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Verify that the FastAPI REST API is responding and listening on port 8000:
                </p>
                <CodeBlock
                  id="curl-health"
                  language="bash"
                  code={`curl http://localhost:8000/api/health`}
                />
                <p className="text-[11px] text-slate-500">
                  Expected JSON output: <code className="font-mono text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">{"{\"status\":\"healthy\",\"uptime\":120,\"runner\":\"running\"}"}</code>
                </p>
              </div>

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setActiveStepId('step-3')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={completedSteps['step-4']}
                      onChange={() => toggleStepCompletion('step-4')}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Mark Step 4 as completed</span>
                  </label>
                  <button
                    onClick={() => setActiveStepId('step-5')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs"
                  >
                    <span>Next: Dashboard Pairing</span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 5 ================= */}
          {activeStepId === 'step-5' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <span>Step 5 of 5</span>
                  <span>•</span>
                  <span>Mission Control Pairing</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Dashboard Pairing &amp; Remote Management
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Link this React dashboard directly to your live OCI instance using secure <code className="font-mono text-slate-800">X-API-Key</code> authenticated REST and WebSocket endpoints.
                </p>
              </div>

              {/* Pairing Instructions */}
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    How Authentication &amp; Live Feeds Work
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5 text-emerald-600" />
                        <span>HTTP REST Requests</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Every action (modifying target prices, toggling the bot, or triggering scans) sends an HTTP header: <code className="font-mono text-slate-900 bg-slate-100 px-1 rounded">X-API-Key: &lt;BOT_API_KEY&gt;</code>.
                      </p>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Real-Time WebSocket Feed</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        The live terminal streams container logs, price changes, and order executions via <code className="font-mono text-slate-900 bg-slate-100 px-1 rounded">ws://&lt;OCI_IP&gt;:8000/ws/telemetry</code>.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Direct Action Card */}
                <div className="bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/20 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="space-y-1 text-center sm:text-left">
                    <h3 className="text-sm font-bold text-slate-900">
                      Ready to Link Your Cloud Bot?
                    </h3>
                    <p className="text-xs text-slate-600">
                      Open the connection dialog, enter your OCI Public IP, and ping your container.
                    </p>
                  </div>
                  {onOpenConnectModal && (
                    <button
                      onClick={onOpenConnectModal}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:shadow-lg cursor-pointer flex items-center gap-2 shrink-0"
                    >
                      <Key className="w-4 h-4" />
                      <span>Configure OCI Connection Now</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setActiveStepId('step-4')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={completedSteps['step-5']}
                      onChange={() => toggleStepCompletion('step-5')}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Mark Step 5 as completed</span>
                  </label>
                  <button
                    onClick={() => setActiveStepId('troubleshooting')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs"
                  >
                    <span>View Troubleshooting &amp; FAQs</span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= TROUBLESHOOTING & FAQS ================= */}
          {activeStepId === 'troubleshooting' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <span>Knowledge Base</span>
                  <span>•</span>
                  <span>Debugging Guide</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Troubleshooting &amp; Frequently Asked Questions
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Common setup hurdles, ARM64 container caveats, and security best practices.
                </p>
              </div>

              {/* Search FAQs */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search issues (e.g. '401', 'ARM64', 'Cloudflare', 'timeout')..."
                  value={searchFaq}
                  onChange={(e) => setSearchFaq(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-900"
                />
              </div>

              {/* FAQ Accordion List */}
              <div className="space-y-4">
                {/* FAQ 1: ARM64 Playwright */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>How do I run Playwright on OCI Ampere A1 (ARM64) Instances?</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Oracle Cloud's Ampere A1 instances run the <code className="font-mono text-slate-800">aarch64</code> (ARM64) architecture. When building Docker on ARM64, Playwright installs the native ARM64 Chromium binaries automatically. If running native Python without Docker, run:
                  </p>
                  <CodeBlock
                    id="faq-arm"
                    language="bash"
                    code={`# On Ubuntu ARM64 host:
sudo apt-get install -y libnss3 libatk-bridge2.0-0 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libasound2
playwright install --with-deps chromium`}
                  />
                </div>

                {/* FAQ 2: 401 Unauthorized */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Why am I receiving "401 Unauthorized: Invalid X-API-Key"?</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    The secret key entered in your dashboard must match the <code className="font-mono text-slate-800">BOT_API_KEY</code> specified in your server's <code className="font-mono text-slate-800">/opt/pokebot/.env</code> file. Check your server file by running:
                  </p>
                  <CodeBlock
                    id="faq-env"
                    language="bash"
                    code={`grep BOT_API_KEY /opt/pokebot/.env`}
                  />
                  <p className="text-[11px] text-slate-600">
                    If you change the key in <code className="font-mono text-slate-800">.env</code>, restart the container with <code className="font-mono text-slate-800">docker compose restart pokebot</code>.
                  </p>
                </div>

                {/* FAQ 3: Cloudflare & Anti-Bot Evasion */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>What if an online retailer triggers Cloudflare anti-bot verification?</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    If retailer algorithms challenge your datacenter IP:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-600">
                    <li>
                      <strong>Residential Proxy:</strong> Add your residential proxy provider URL (e.g. BrightData, Smartproxy) to <code className="font-mono text-slate-800">PROXY_SERVER=http://user:pass@host:port</code> in <code className="font-mono text-slate-800">.env</code>.
                    </li>
                    <li>
                      <strong>Jitter Delay:</strong> Increase <code className="font-mono text-slate-800">POLL_INTERVAL_MIN=15.0</code> and <code className="font-mono text-slate-800">POLL_INTERVAL_MAX=30.0</code> to mimic human browsing intervals.
                    </li>
                    <li>
                      <strong>Playwright Stealth:</strong> Our included container already applies <code className="font-mono text-slate-800">navigator.webdriver = undefined</code> stealth injection and randomized user-agents.
                    </li>
                  </ul>
                </div>

                {/* FAQ 4: Connection Timeout on Port 8000 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Test Connection hangs or times out after 10 seconds?</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    A connection timeout almost always indicates a firewall rule issue. Double check:
                  </p>
                  <ol className="list-decimal pl-5 space-y-1 text-[11px] text-slate-600">
                    <li>OCI Console: VCN Security List has an Ingress Rule allowing Port 8000 from 0.0.0.0/0.</li>
                    <li>
                      Ubuntu VM Host: The rule was added at position 6 in iptables (<code className="font-mono text-slate-800">sudo iptables -I INPUT 6 ...</code>). If placed after rule 6, the default REJECT rule drops the packet first.
                    </li>
                    <li>Container Status: Ensure Docker is actually running (<code className="font-mono text-slate-800">docker ps</code>).</li>
                  </ol>
                </div>
              </div>

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setActiveStepId('step-5')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back to Step 5</span>
                </button>
                <div className="text-xs text-slate-500 font-medium">
                  Need more help? Review the full source code in the <strong>Production Code Deliverables</strong> tab.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
