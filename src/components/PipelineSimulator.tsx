import React, { useState } from 'react';
import { BotConfig, ScrapedListing, SimulationStep } from '../types';
import { Play, RotateCcw, Database, Bell, Globe, CheckCircle2, XCircle, AlertCircle, ShoppingCart, Terminal } from 'lucide-react';

interface PipelineSimulatorProps {
  config: BotConfig;
}

const SAMPLE_MOCK_LISTINGS: ScrapedListing[] = [
  {
    id: '385920194821',
    platform: 'ebay',
    title: 'Pokemon Charizard Base Set 4/102 Holo Rare Near Mint NM',
    price: 145.0,
    shipping: 4.95,
    totalPrice: 149.95,
    sellerName: 'PokeVault_Collectibles',
    sellerFeedbackPercent: 99.4,
    sellerFeedbackCount: 1420,
    url: 'https://www.ebay.com/itm/385920194821',
    imageUrl: 'https://images.pokemontcg.io/base1/4_hires.png',
    conditionText: 'Near Mint',
    timestamp: 'Just now'
  },
  {
    id: '294820193850',
    platform: 'ebay',
    title: 'Pokemon Charizard Holo Base Set Custom Proxy Replica Card',
    price: 12.99,
    shipping: 0.0,
    totalPrice: 12.99,
    sellerName: 'CardsCustomArt',
    sellerFeedbackPercent: 97.2,
    sellerFeedbackCount: 110,
    url: 'https://www.ebay.com/itm/294820193850',
    imageUrl: 'https://images.pokemontcg.io/base1/4.png',
    conditionText: 'Brand New',
    timestamp: '1m ago'
  },
  {
    id: '184920492812',
    platform: 'ebay',
    title: 'Umbreon VMAX Alternate Art 215/203 Evolving Skies Near Mint NM',
    price: 395.0,
    shipping: 0.0,
    totalPrice: 395.0,
    sellerName: 'Elite_Card_Boutique',
    sellerFeedbackPercent: 99.8,
    sellerFeedbackCount: 3890,
    url: 'https://www.ebay.com/itm/184920492812',
    imageUrl: 'https://images.pokemontcg.io/swsh7/215_hires.png',
    conditionText: 'Near Mint',
    timestamp: '2m ago'
  },
  {
    id: '492018392019',
    platform: 'ebay',
    title: 'Charizard Base Set 1st Edition PSA 10 Gem Mint',
    price: 9800.0,
    shipping: 25.0,
    totalPrice: 9825.0,
    sellerName: 'GrailCardInvestor',
    sellerFeedbackPercent: 100.0,
    sellerFeedbackCount: 450,
    url: 'https://www.ebay.com/itm/492018392019',
    imageUrl: 'https://images.pokemontcg.io/base1/4_hires.png',
    conditionText: 'Graded PSA 10',
    timestamp: '3m ago'
  },
  {
    id: '582910394812',
    platform: 'ebay',
    title: 'Pokemon Charizard Holo 4/102 Base Set Damaged Heavy Play',
    price: 65.0,
    shipping: 3.5,
    totalPrice: 68.5,
    sellerName: 'NewSeller_99',
    sellerFeedbackPercent: 91.2,
    sellerFeedbackCount: 12,
    url: 'https://www.ebay.com/itm/582910394812',
    imageUrl: 'https://images.pokemontcg.io/base1/4.png',
    conditionText: 'Damaged',
    timestamp: '5m ago'
  }
];

export const PipelineSimulator: React.FC<PipelineSimulatorProps> = ({ config }) => {
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<SimulationStep[]>([]);
  const [seenDb, setSeenDb] = useState<{ id: string; title: string; price: number; timestamp: string }[]>([
    { id: '112233445566', title: 'Sample Cached Card (Historical Seen Item)', price: 120.0, timestamp: '1 hour ago' }
  ]);
  const [activeTab, setActiveTab] = useState<'timeline' | 'discord' | 'database' | 'playwright'>('timeline');
  const [latestMatch, setLatestMatch] = useState<{ listing: ScrapedListing; reason: string } | null>(null);

  const addLog = (stage: SimulationStep['stage'], status: SimulationStep['status'], message: string, metadata?: any) => {
    setLogs(prev => [
      {
        id: Date.now() + Math.random(),
        timestamp: new Date().toLocaleTimeString(),
        stage,
        status,
        message,
        metadata
      },
      ...prev
    ]);
  };

  const handleRunSimulation = async () => {
    setIsRunning(true);
    setLogs([]);
    setLatestMatch(null);

    addLog('POLLER', 'info', `Initialized poller with query: "${config.searchQuery}"`);
    await new Promise(r => setTimeout(r, 600));

    addLog('POLLER', 'info', `Rotated user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36...`);
    addLog('POLLER', 'success', `Scraped ${SAMPLE_MOCK_LISTINGS.length} raw search listings from eBay /sch/ endpoint.`);
    await new Promise(r => setTimeout(r, 800));

    for (const listing of SAMPLE_MOCK_LISTINGS) {
      // 1. SQLite Deduplication Check
      const alreadySeen = seenDb.some(item => item.id === listing.id);
      if (alreadySeen) {
        addLog('DEDUPLICATION', 'warning', `Skipping item ${listing.id}: Already present in SQLite seen_listings table.`);
        continue;
      }

      // Record in DB
      setSeenDb(prev => [
        { id: listing.id, title: listing.title, price: listing.totalPrice, timestamp: 'Just now' },
        ...prev
      ]);
      addLog('DEDUPLICATION', 'info', `Item ${listing.id} marked as seen in SQLite database.`);
      await new Promise(r => setTimeout(r, 400));

      // 2. Evaluation against config.targets
      let matchedTarget = null;
      let rejectionReason = '';

      for (const target of config.targets) {
        if (!target.enabled) continue;

        const titleLower = listing.title.toLowerCase();

        if (!titleLower.includes(target.name.toLowerCase())) {
          rejectionReason = `Title does not contain target name "${target.name}"`;
          continue;
        }

        // Check exclusions
        const hasExcluded = target.excludedKeywords.some(kw => titleLower.includes(kw.toLowerCase()));
        if (hasExcluded) {
          rejectionReason = `Disqualified by excluded keywords (${target.excludedKeywords.join(', ')})`;
          break;
        }

        // Check conditions
        const hasCondition = target.conditionKeywords.some(kw => titleLower.includes(kw.toLowerCase()));
        if (!hasCondition) {
          rejectionReason = `Listing does not match allowed condition keywords`;
          continue;
        }

        // Check total price
        if (listing.totalPrice > target.maxPrice) {
          rejectionReason = `Total price $${listing.totalPrice.toFixed(2)} exceeds target max $${target.maxPrice.toFixed(2)}`;
          continue;
        }

        // Check seller rating
        if (listing.sellerFeedbackPercent < target.minSellerFeedbackPercent) {
          rejectionReason = `Seller feedback ${listing.sellerFeedbackPercent}% < required ${target.minSellerFeedbackPercent}%`;
          continue;
        }

        matchedTarget = target;
        break;
      }

      if (matchedTarget) {
        addLog('EVALUATION', 'success', `MATCH FOUND: "${listing.title}" ($${listing.totalPrice.toFixed(2)} total) matched rule "${matchedTarget.name}"!`);
        setLatestMatch({ listing, reason: `Matched target "${matchedTarget.name}" (Max: $${matchedTarget.maxPrice.toFixed(2)})` });
        await new Promise(r => setTimeout(r, 600));

        // 3. Tier 1 Webhook Dispatch
        addLog('TIER_1_ALERT', 'success', `Tier 1: Dispatched Discord embed & Telegram notification to channels.`);
        await new Promise(r => setTimeout(r, 800));

        // 4. Tier 2 Action Execution
        if (!config.enableAutoBuy) {
          addLog('TIER_2_PLAYWRIGHT', 'info', `Auto-buy disabled (ENABLE_AUTO_BUY=false). Tier 2 skipped in safe alert mode.`);
        } else {
          addLog('TIER_2_PLAYWRIGHT', 'info', `Launching Playwright persistent browser context at "${config.browserUserDataDir}"...`);
          await new Promise(r => setTimeout(r, 600));
          addLog('TIER_2_PLAYWRIGHT', 'info', `Injected stealth evasion scripts (masked navigator.webdriver & Chrome plugins).`);
          addLog('TIER_2_PLAYWRIGHT', 'info', `Navigated to ${listing.url}`);
          await new Promise(r => setTimeout(r, 700));
          addLog('TIER_2_PLAYWRIGHT', 'info', `Located "#binBtn_btn" Buy-It-Now selector. Simulated click.`);
          await new Promise(r => setTimeout(r, 700));

          if (config.buyDryRun) {
            addLog('TIER_2_PLAYWRIGHT', 'warning', `[DRY RUN SAFEGUARD] Reached final checkout screen. Captured proof screenshot to ./data/screenshots/checkout_${listing.id}.png. Did NOT click "Confirm and Pay".`);
          } else {
            addLog('TIER_2_PLAYWRIGHT', 'success', `[LIVE ORDER ARMED] Clicked "Confirm and Pay". Verified order completion ID #EBAY-8492019482.`);
          }
        }
      } else {
        addLog('EVALUATION', 'warning', `Rejected "${listing.title.substring(0, 42)}...": ${rejectionReason}`);
      }

      await new Promise(r => setTimeout(r, 300));
    }

    addLog('POLLER', 'info', `Cycle complete. Sleeping with randomized jitter delay (${config.pollIntervalMin}s - ${config.pollIntervalMax}s)...`);
    setIsRunning(false);
  };

  const handleClearDb = () => {
    setSeenDb([]);
    addLog('DEDUPLICATION', 'info', 'Flushed SQLite seen_listings table cache.');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Simulator Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            2-Tier Event Bus & Execution Pipeline Simulator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Test and observe the end-to-end scraper, SQLite deduplicator, Discord alert dispatcher, and Playwright browser checkout.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleClearDb}
            id="clear-db-btn"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Deduplication DB</span>
          </button>

          <button
            onClick={handleRunSimulation}
            disabled={isRunning}
            id="run-simulation-btn"
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-all shadow-xs cursor-pointer disabled:opacity-60"
          >
            <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            <span>{isRunning ? 'Executing Simulation Cycle...' : 'Run Simulation Cycle'}</span>
          </button>
        </div>
      </div>

      {/* Visual Pipeline Stages */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">1. Poller</span>
            <Globe className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xs font-semibold text-slate-900 truncate">{config.searchQuery}</div>
          <div className="text-[11px] text-slate-500 font-mono mt-0.5">Jitter: {config.pollIntervalMin}-{config.pollIntervalMax}s</div>
        </div>

        <div className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">2. SQLite Dedup</span>
            <Database className="w-4 h-4 text-cyan-600" />
          </div>
          <div className="mt-2 text-xs font-semibold text-slate-900">{seenDb.length} Seen Listings</div>
          <div className="text-[11px] text-slate-500 mt-0.5">7-Day Auto TTL Cleanup</div>
        </div>

        <div className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">3. Tier 1 Alert</span>
            <Bell className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-xs font-semibold text-slate-900">Discord & Telegram</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Instant Embed Dispatch</div>
        </div>

        <div className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">4. Tier 2 Auto-Buy</span>
            <ShoppingCart className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-xs font-semibold text-slate-900">
            {config.enableAutoBuy ? (config.buyDryRun ? 'Dry Run Safe' : 'Live Buy Armed') : 'Alert Mode'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Playwright Headless</div>
        </div>
      </div>

      {/* Main Tabbed Interface */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-4 pt-2 gap-2">
          <button
            onClick={() => setActiveTab('timeline')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-all cursor-pointer ${
              activeTab === 'timeline'
                ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Live Execution Log ({logs.length})
          </button>

          <button
            onClick={() => setActiveTab('discord')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-all cursor-pointer ${
              activeTab === 'discord'
                ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Discord Embed Preview
          </button>

          <button
            onClick={() => setActiveTab('database')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-all cursor-pointer ${
              activeTab === 'database'
                ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            SQLite Dedup Table ({seenDb.length})
          </button>

          <button
            onClick={() => setActiveTab('playwright')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-all cursor-pointer ${
              activeTab === 'playwright'
                ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Playwright Browser State
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-5 min-h-[380px]">
          {activeTab === 'timeline' && (
            <div className="space-y-2">
              {logs.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs">
                  <Terminal className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  No simulation logs yet. Click <strong>"Run Simulation Cycle"</strong> above to see the asynchronous poller in action.
                </div>
              ) : (
                logs.map(log => (
                  <div
                    key={log.id}
                    className="flex items-start gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs font-mono"
                  >
                    <span className="text-slate-400 text-[11px] shrink-0 pt-0.5">{log.timestamp}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                        log.stage === 'POLLER' ? 'bg-blue-100 text-blue-800' :
                        log.stage === 'DEDUPLICATION' ? 'bg-cyan-100 text-cyan-800' :
                        log.stage === 'EVALUATION' ? 'bg-purple-100 text-purple-800' :
                        log.stage === 'TIER_1_ALERT' ? 'bg-indigo-100 text-indigo-800' :
                        'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {log.stage}
                    </span>
                    <div className="flex-1 text-slate-800 break-all">
                      {log.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline mr-1 -mt-0.5" />}
                      {log.status === 'error' && <XCircle className="w-3.5 h-3.5 text-rose-600 inline mr-1 -mt-0.5" />}
                      {log.status === 'warning' && <AlertCircle className="w-3.5 h-3.5 text-amber-600 inline mr-1 -mt-0.5" />}
                      {log.message}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'discord' && (
            <div className="max-w-xl mx-auto p-4 bg-[#313338] rounded-xl text-slate-200 shadow-md font-sans">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-full bg-emerald-700 flex items-center justify-center font-bold text-xs text-white">
                  PB
                </div>
                <div>
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <span>PokeBot Restock Sniper</span>
                    <span className="bg-[#5865F2] text-white text-[10px] px-1 rounded font-mono">BOT</span>
                  </div>
                  <div className="text-[10px] text-slate-400">Today at {new Date().toLocaleTimeString()}</div>
                </div>
              </div>

              {/* Discord Embed Box */}
              <div className="border-l-4 border-[#57F287] bg-[#2B2D31] rounded-r-lg p-3.5">
                <div className="text-xs font-bold text-white hover:underline cursor-pointer">
                  ⚡ Pokémon Match: {latestMatch?.listing.title || 'Charizard Base Set 4/102 Holo Rare Near Mint NM'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 mb-3">
                  <strong>Target Match:</strong> Charizard (Max Threshold: $175.00)
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                  <div className="bg-[#1E1F22] p-2 rounded">
                    <span className="text-[10px] text-slate-400 block">💰 Item Price</span>
                    <span className="font-semibold text-white">
                      ${latestMatch?.listing.price.toFixed(2) || '145.00'}
                    </span>
                  </div>
                  <div className="bg-[#1E1F22] p-2 rounded">
                    <span className="text-[10px] text-slate-400 block">📦 Shipping</span>
                    <span className="font-semibold text-white">
                      ${latestMatch?.listing.shipping.toFixed(2) || '4.95'}
                    </span>
                  </div>
                  <div className="bg-[#1E1F22] p-2 rounded">
                    <span className="text-[10px] text-slate-400 block">💳 Total Cost</span>
                    <span className="font-bold text-emerald-400">
                      ${latestMatch?.listing.totalPrice.toFixed(2) || '149.95'}
                    </span>
                  </div>
                  <div className="bg-[#1E1F22] p-2 rounded">
                    <span className="text-[10px] text-slate-400 block">🏪 Seller Rating</span>
                    <span className="font-semibold text-white">
                      {latestMatch?.listing.sellerFeedbackPercent || 99.4}% ({latestMatch?.listing.sellerFeedbackCount || 1420})
                    </span>
                  </div>
                </div>

                <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-700/60 flex items-center justify-between">
                  <span>PokeBot 24/7 Inventory Sniper • Headless Automation Engine</span>
                  <span className="font-mono">TIER_1_ALERT</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'database' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  SQLite Database: <code className="font-mono text-slate-800">{config.sqliteDbPath}</code>
                </span>
                <span className="text-xs text-slate-500">Total Tracked: {seenDb.length} records</span>
              </div>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Listing ID (PK)</th>
                      <th className="p-2.5">Title</th>
                      <th className="p-2.5">Total Price</th>
                      <th className="p-2.5">First Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {seenDb.map(row => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="p-2.5 text-emerald-700 font-semibold">{row.id}</td>
                        <td className="p-2.5 text-slate-800 max-w-xs truncate">{row.title}</td>
                        <td className="p-2.5 text-slate-900">${row.price.toFixed(2)}</td>
                        <td className="p-2.5 text-slate-400">{row.timestamp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'playwright' && (
            <div className="max-w-2xl mx-auto p-4 border border-slate-200 rounded-xl bg-slate-900 text-slate-200 font-mono text-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-rose-500"></div>
                  <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                  <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
                  <span className="text-slate-400 text-[11px] ml-2">Playwright Chromium (Persistent Session Context)</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-emerald-400">
                  {config.headlessBrowser ? 'HEADLESS=TRUE' : 'HEADED'}
                </span>
              </div>

              <div className="space-y-1.5 text-slate-300 text-[11px]">
                <div>&gt; launch_persistent_context(user_data_dir="{config.browserUserDataDir}")</div>
                <div>&gt; inject_stealth_scripts(page) → [navigator.webdriver masked, chrome mock injected]</div>
                <div>&gt; page.goto("https://www.ebay.com/itm/385920194821") [HTTP 200 OK]</div>
                <div>&gt; locator("#binBtn_btn").click() → Redirecting to checkout portal...</div>
                <div>&gt; Verified authenticated session cookies (No 2FA prompted)</div>
                <div className="text-amber-400">
                  &gt; [CIRCUIT BREAKER: BUY_DRY_RUN=True] Captured screenshot proof to ./data/screenshots/checkout_385920194821.png
                </div>
                <div className="text-emerald-400">&gt; Status: SIMULATION COMPLETED SAFELY</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
