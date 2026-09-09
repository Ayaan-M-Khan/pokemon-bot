import React, { useState } from 'react';
import { BotConfig } from './types';
import { LiveTelemetryCommandCenter } from './components/LiveTelemetryCommandCenter';
import { CodeExplorer } from './components/CodeExplorer';
import { ConfigBuilder } from './components/ConfigBuilder';
import { PipelineSimulator } from './components/PipelineSimulator';
import { SetupGuide } from './components/SetupGuide';
import { WebhookTester } from './components/WebhookTester';
import { OciConnectionModal } from './components/OciConnectionModal';
import { 
  Terminal, 
  Sliders, 
  PlayCircle, 
  Server, 
  BellRing, 
  ShieldCheck, 
  FolderArchive, 
  Flame,
  Radio,
  Key,
  BookOpen
} from 'lucide-react';
import JSZip from 'jszip';
import { BOT_SOURCE_FILES } from './data/botSourceFiles';

const DEFAULT_CONFIG: BotConfig = {
  searchQuery: 'Pokemon Card Charizard Holo',
  pollIntervalMin: 12.0,
  pollIntervalMax: 24.0,
  requestTimeout: 15,
  maxRetries: 4,
  enableAutoBuy: false,
  buyDryRun: true,
  maxDailyPurchases: 2,
  totalBudgetCapUsd: 300.0,
  discordWebhookUrl: '',
  telegramBotToken: '',
  telegramChatId: '',
  browserUserDataDir: './browser_data',
  headlessBrowser: true,
  browserSlowMo: 100,
  proxyServer: '',
  sqliteDbPath: './data/seen_listings.db',
  logLevel: 'INFO',
  cooldownSeconds: 120,
  targets: [
    {
      id: 'target-1',
      name: 'Charizard',
      setName: 'Base Set',
      conditionKeywords: ['NM', 'Near Mint', 'PSA', 'Mint', 'CGC 8', 'CGC 9', 'PSA 8', 'PSA 9', 'PSA 10'],
      excludedKeywords: ['proxy', 'digital', 'damaged', 'replica', 'custom', 'reprint'],
      maxPrice: 175.0,
      minSellerFeedbackPercent: 98.0,
      minSellerFeedbackCount: 30,
      minMarketDiscountPercent: 15.0,
      enabled: true,
    },
    {
      id: 'target-2',
      name: 'Umbreon VMAX',
      setName: 'Evolving Skies',
      conditionKeywords: ['NM', 'Near Mint', 'Pack Fresh', 'PSA 9', 'PSA 10'],
      excludedKeywords: ['oversized', 'jumbo', 'digital', 'fake'],
      maxPrice: 450.0,
      minSellerFeedbackPercent: 99.0,
      minSellerFeedbackCount: 50,
      minMarketDiscountPercent: 12.0,
      enabled: true,
    },
    {
      id: 'target-3',
      name: 'Gengar VMAX',
      setName: 'Fusion Strike',
      conditionKeywords: ['NM', 'Near Mint', 'Alt Art'],
      excludedKeywords: ['damaged', 'proxy'],
      maxPrice: 220.0,
      minSellerFeedbackPercent: 98.5,
      minSellerFeedbackCount: 25,
      minMarketDiscountPercent: 15.0,
      enabled: true,
    }
  ],
};

export default function App() {
  const [activeView, setActiveView] = useState<'telemetry' | 'code' | 'config' | 'simulator' | 'deployment' | 'webhook'>('telemetry');
  const [config, setConfig] = useState<BotConfig>(DEFAULT_CONFIG);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [isOciModalOpen, setIsOciModalOpen] = useState(false);

  const handleDownloadFullZip = async () => {
    try {
      setDownloadingZip(true);
      const zip = new JSZip();
      BOT_SOURCE_FILES.forEach(f => {
        zip.file(f.name, f.content);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pokebot-inventory-sniper.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download zip', err);
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans">
      {/* Top Application Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            {/* Logo and App Title */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-xs">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold text-slate-900 tracking-tight">
                    PokeBot 24/7 Sniper &amp; Telemetry Engine
                  </h1>
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                    Phase 2 Integration
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  FastAPI REST Bridge • Live WebSocket Stream • SQLite Target Watchlist • Playwright Stealth
                </p>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveView('deployment')}
                id="header-setup-guide-btn"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer border border-slate-200"
              >
                <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Setup &amp; OCI Guide</span>
                <span className="sm:hidden">Guide</span>
              </button>

              <button
                onClick={() => setIsOciModalOpen(true)}
                id="header-oci-connect-btn"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer border border-slate-200"
              >
                <Key className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Connect OCI Host</span>
                <span className="sm:hidden">OCI</span>
              </button>

              <button
                onClick={handleDownloadFullZip}
                id="header-download-zip-btn"
                disabled={downloadingZip}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{downloadingZip ? 'Packaging...' : 'Download Bot Bundle (.zip)'}</span>
                <span className="sm:hidden">.ZIP</span>
              </button>
            </div>
          </div>

          {/* Navigation Bar */}
          <nav className="flex space-x-1 sm:space-x-2 border-t border-slate-100 py-1.5 overflow-x-auto scrollbar-none">
            <button
              onClick={() => setActiveView('telemetry')}
              id="nav-tab-telemetry"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
                activeView === 'telemetry'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              <span>Live Telemetry &amp; Controls</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </button>

            <button
              onClick={() => setActiveView('deployment')}
              id="nav-tab-deployment"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
                activeView === 'deployment'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>Setup &amp; Deployment Guide</span>
              <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-400 text-[10px] rounded font-semibold">OCI</span>
            </button>

            <button
              onClick={() => setActiveView('code')}
              id="nav-tab-code"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
                activeView === 'code'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Production Code Deliverables</span>
            </button>

            <button
              onClick={() => setActiveView('config')}
              id="nav-tab-config"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
                activeView === 'config'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Card Filters &amp; .env Config</span>
            </button>

            <button
              onClick={() => setActiveView('simulator')}
              id="nav-tab-simulator"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
                activeView === 'simulator'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>2-Tier Pipeline Simulator</span>
            </button>

            <button
              onClick={() => setActiveView('webhook')}
              id="nav-tab-webhook"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
                activeView === 'webhook'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Webhook Tester</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeView === 'telemetry' && <LiveTelemetryCommandCenter />}
        {activeView === 'deployment' && (
          <SetupGuide onOpenConnectModal={() => setIsOciModalOpen(true)} />
        )}
        {activeView === 'code' && <CodeExplorer />}
        {activeView === 'config' && <ConfigBuilder config={config} onChange={setConfig} />}
        {activeView === 'simulator' && <PipelineSimulator config={config} />}
        {activeView === 'webhook' && <WebhookTester config={config} />}
      </main>

      {/* Global OCI Remote Connection Modal */}
      <OciConnectionModal
        isOpen={isOciModalOpen}
        onClose={() => setIsOciModalOpen(false)}
        onConnected={() => {}}
      />

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>PokeBot Systems Automation Engine • Phase 2 Full Integration Suite</span>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span>FastAPI &amp; WebSockets</span>
            <span>•</span>
            <span>SQLite Dynamic Target Watchlist</span>
            <span>•</span>
            <span>Budget &amp; Cooldown Guardrails</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
