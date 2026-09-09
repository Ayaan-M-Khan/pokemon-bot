import React, { useState, useEffect, useCallback } from 'react';
import {
  BotStatusResponse,
  CardTarget,
  ContainerHealthResponse,
  BotStatsResponse,
  PurchaseItem,
  TelemetryEvent
} from '../types';
import { botApi } from '../services/api';
import { useBotSocket } from '../hooks/useBotSocket';
import { LiveTerminal } from './LiveTerminal';
import { WatchlistManager } from './WatchlistManager';
import { PurchaseHistoryTable } from './PurchaseHistoryTable';
import { ArbitrageInspector } from './ArbitrageInspector';
import { OciConnectionModal } from './OciConnectionModal';
import { 
  Radio, 
  Play, 
  Pause, 
  RotateCw, 
  ShieldCheck, 
  AlertCircle, 
  ShoppingBag, 
  DollarSign, 
  Layers, 
  CheckCircle2, 
  Zap, 
  Clock, 
  Terminal, 
  Sparkles,
  Server,
  Cpu,
  Key,
  Shield,
  Activity,
  HardDrive
} from 'lucide-react';

export const LiveTelemetryCommandCenter: React.FC = () => {
  const [health, setHealth] = useState<ContainerHealthResponse | null>(null);
  const [stats, setStats] = useState<BotStatsResponse | null>(null);
  const [status, setStatus] = useState<BotStatusResponse | null>(null);
  const [isLiveApi, setIsLiveApi] = useState(false);
  const [targets, setTargets] = useState<CardTarget[]>([]);
  const [purchases, setPurchases] = useState<PurchaseItem[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'terminal' | 'watchlist' | 'purchases' | 'arbitrage'>('terminal');
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [isOciModalOpen, setIsOciModalOpen] = useState(false);

  // WebSocket Live Feed Hook
  const {
    status: wsStatus,
    events,
    clearLogs,
    injectEvent,
    isPausedStream,
    setIsPausedStream,
    reconnect,
  } = useBotSocket();

  // Load health, stats, targets, and purchases from API
  const refreshData = useCallback(async () => {
    try {
      const [healthRes, statsRes, targetsRes, purchasesRes] = await Promise.all([
        botApi.getHealth(),
        botApi.getStats(),
        botApi.getTargets(),
        botApi.getPurchases(50),
      ]);

      setHealth(healthRes.data);
      setStats(statsRes.data);
      setIsLiveApi(healthRes.isLive || statsRes.isLive);
      setTargets(targetsRes.data);
      setPurchases(purchasesRes.data);

      // Also refresh fallback status
      const { data: statusData } = await botApi.getStatus();
      setStatus(statusData);
    } catch (err) {
      console.error('Failed refreshing bot data', err);
    }
  }, []);

  useEffect(() => {
    refreshData();
    const interval = setInterval(refreshData, 5000);
    return () => clearInterval(interval);
  }, [refreshData]);

  // Actions
  const handleToggleBot = async () => {
    setLoadingAction('toggle_bot');
    try {
      const res = await botApi.toggleBot();
      injectEvent({
        id: Date.now(),
        eventType: 'STATUS_CHANGE',
        stage: 'POLLER',
        status: res.isPaused ? 'warning' : 'success',
        message: res.message,
        timestamp: new Date().toISOString(),
      });
      await refreshData();
    } finally {
      setLoadingAction(null);
    }
  };

  const handleManualPoll = async () => {
    setLoadingAction('poll');
    try {
      await botApi.triggerPoll();
      injectEvent({
        id: Date.now(),
        eventType: 'POLL_TRIGGERED',
        stage: 'POLLER',
        status: 'info',
        message: 'Manual search poll requested across active targets.',
        timestamp: new Date().toISOString(),
      });
      await refreshData();
    } finally {
      setLoadingAction(null);
    }
  };

  const handleEmergencyKill = async () => {
    setLoadingAction('kill');
    try {
      await botApi.emergencyKill();
      injectEvent({
        id: Date.now(),
        eventType: 'KILLSWITCH_ENGAGED',
        stage: 'TIER_2_BUY',
        status: 'error',
        message: 'EMERGENCY KILLSWITCH TRIGGERED: Operations frozen.',
        timestamp: new Date().toISOString(),
      });
      await refreshData();
    } finally {
      setLoadingAction(null);
    }
  };

  const handleResetKillswitch = async () => {
    setLoadingAction('reset_kill');
    try {
      await botApi.resetKillswitch();
      injectEvent({
        id: Date.now(),
        eventType: 'STATUS_CHANGE',
        stage: 'POLLER',
        status: 'info',
        message: 'Emergency killswitch reset. Resuming operations.',
        timestamp: new Date().toISOString(),
      });
      await refreshData();
    } finally {
      setLoadingAction(null);
    }
  };

  // Target CRUD handlers
  const handleAddTarget = async (newTarget: Omit<CardTarget, 'id'>) => {
    await botApi.createTarget(newTarget);
    await refreshData();
  };

  const handleUpdateTarget = async (id: string, updates: Partial<CardTarget>) => {
    await botApi.updateTarget(id, updates);
    await refreshData();
  };

  const handleToggleTarget = async (id: string) => {
    await botApi.toggleTarget(id);
    await refreshData();
  };

  const handleDeleteTarget = async (id: string) => {
    await botApi.deleteTarget(id);
    await refreshData();
  };

  const formatTimeAgo = (isoStr: string | null) => {
    if (!isoStr) return 'Never';
    const diffSec = Math.round((Date.now() - new Date(isoStr).getTime()) / 1000);
    if (diffSec < 5) return 'Just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ago`;
  };

  const isPaused = stats?.isPaused ?? status?.status === 'PAUSED';
  const isKilled = status?.killswitchEngaged || health?.runnerStatus === 'killswitch';
  const connConfig = botApi.getConnectionConfig();

  return (
    <div className="space-y-6">
      {/* OCI Connection Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white shadow-2xs ${
            isLiveApi ? 'bg-emerald-600' : 'bg-slate-700'
          }`}>
            <Server className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">
                Remote OCI Instance:
              </span>
              <span className="font-mono text-xs text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                {connConfig.apiUrl}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isLiveApi
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isLiveApi ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'}`} />
                <span>{isLiveApi ? 'CONNECTED (OCI)' : 'LOCAL DEMO FALLBACK'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Admin endpoints secured with <code className="font-mono text-slate-700">X-API-Key</code> • Live WebSocket: <code className="font-mono text-slate-700">wsStatus: {wsStatus}</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsOciModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <Key className="w-3.5 h-3.5 text-emerald-600" />
            <span>Configure Host &amp; Key</span>
          </button>
          <button
            onClick={refreshData}
            title="Refresh metrics now"
            className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary Telemetry Cards (Fulfilling Container Health, Live Stats, and Action Toggle) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Docker Container Health */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Server className="w-4 h-4 text-emerald-600" />
                <span>Docker Container Health</span>
              </span>
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase ${
                health?.status === 'healthy' || health?.status === 'online'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-rose-100 text-rose-800'
              }`}>
                {health?.status || 'HEALTHY'}
              </span>
            </div>

            <div className="space-y-3">
              {/* Uptime */}
              <div>
                <div className="text-[11px] text-slate-500">Container Uptime</div>
                <div className="text-xl font-mono font-bold text-slate-900">
                  {health?.uptimeFormatted || '2h 3m 40s'}
                </div>
              </div>

              {/* Memory Usage */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                  <span>Memory (RSS)</span>
                  <span className="font-mono font-bold">
                    {health?.memoryMb?.rss ?? 214.5} MB / {health?.memoryMb?.totalSystemMb ?? 1024} MB ({health?.memoryMb?.usagePercent ?? 20.9}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, health?.memoryMb?.usagePercent ?? 20.9)}%` }}
                  />
                </div>
              </div>

              {/* Host & Python Details */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                <span>Runner: <strong className="text-slate-800 font-mono">{health?.runnerStatus || 'running'}</strong></span>
                <span>Host: <strong className="text-slate-800 font-mono">{health?.host || 'oci-compute'}</strong></span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Live Bot Statistics & Budget */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <span>Live Bot Statistics</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-full bg-slate-100 text-slate-700">
                {stats?.totalPurchases ?? 4} Items Bought
              </span>
            </div>

            <div className="space-y-3">
              {/* Total Spent vs Daily Cap */}
              <div>
                <div className="text-[11px] text-slate-500">Total Spent Today</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-mono font-bold text-slate-900">
                    ${(stats?.totalSpent ?? 168.50).toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-500">
                    / ${(stats?.dailySpendingCap ?? 400.00).toFixed(2)} cap
                  </span>
                </div>
              </div>

              {/* Budget Bar */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                  <span>Remaining Budget</span>
                  <span className="font-mono font-bold text-emerald-700">
                    ${(stats?.remainingBudget ?? 231.50).toFixed(2)} ({stats?.budgetUtilizationPercent ?? 42.1}% used)
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, stats?.budgetUtilizationPercent ?? 42.1)}%` }}
                  />
                </div>
              </div>

              {/* Last Scan Time */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                <span>Last Scan:</span>
                <span className="font-mono font-semibold text-slate-800 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {formatTimeAgo(stats?.lastScanTime || null)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Bot State & Immediate Controls */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span>Monitoring State</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  isKilled
                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                    : isPaused
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isPaused ? 'bg-amber-600' : 'bg-emerald-600 animate-pulse'}`} />
                <span>{isKilled ? 'KILLSWITCH' : isPaused ? 'PAUSED' : 'RUNNING 24/7'}</span>
              </span>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              {isPaused
                ? 'Bot is paused. Polling loop is idle; no purchases or alerts will execute.'
                : 'Bot is active. Continuously polling eBay & evaluating targets with stealth delays.'}
            </p>

            {/* Immediate Action Buttons */}
            <div className="space-y-2">
              <button
                onClick={handleToggleBot}
                disabled={loadingAction === 'toggle_bot' || isKilled}
                className={`w-full py-2.5 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs disabled:opacity-60 ${
                  isPaused
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-amber-500 hover:bg-amber-600 text-white'
                }`}
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                <span>
                  {loadingAction === 'toggle_bot'
                    ? 'Updating...'
                    : isPaused
                    ? 'Resume Bot Monitoring'
                    : 'Pause Bot Monitoring'}
                </span>
              </button>

              <div className="flex gap-2">
                <button
                  onClick={handleManualPoll}
                  disabled={loadingAction === 'poll' || isPaused || isKilled}
                  className="flex-1 py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${loadingAction === 'poll' ? 'animate-spin' : ''}`} />
                  <span>Manual Scan</span>
                </button>

                {isKilled ? (
                  <button
                    onClick={handleResetKillswitch}
                    className="flex-1 py-2 px-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Reset Killswitch</span>
                  </button>
                ) : (
                  <button
                    onClick={handleEmergencyKill}
                    className="py-2 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    title="Emergency Stop All Operations"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Emergency Stop</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab('terminal')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'terminal'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Live Feed &amp; Console</span>
          </button>

          <button
            onClick={() => setActiveSubTab('watchlist')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'watchlist'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Target Watchlist ({targets.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('purchases')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'purchases'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Purchase History ({purchases.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('arbitrage')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'arbitrage'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Arbitrage Calculator</span>
          </button>
        </div>
      </div>

      {/* Sub-Tab Views */}
      {activeSubTab === 'terminal' && (
        <LiveTerminal
          events={events}
          onClear={clearLogs}
          isPaused={isPausedStream}
          onTogglePause={() => setIsPausedStream(!isPausedStream)}
          onReconnect={reconnect}
        />
      )}

      {activeSubTab === 'watchlist' && (
        <WatchlistManager
          targets={targets}
          onAddTarget={handleAddTarget}
          onUpdateTarget={handleUpdateTarget}
          onToggleTarget={handleToggleTarget}
          onDeleteTarget={handleDeleteTarget}
          onTestArbitrage={() => setActiveSubTab('arbitrage')}
        />
      )}

      {activeSubTab === 'purchases' && (
        <PurchaseHistoryTable
          purchases={purchases}
          onRefresh={refreshData}
        />
      )}

      {activeSubTab === 'arbitrage' && (
        <ArbitrageInspector onPriceChecked={() => refreshData()} />
      )}

      {/* OCI Connection Settings Modal */}
      <OciConnectionModal
        isOpen={isOciModalOpen}
        onClose={() => setIsOciModalOpen(false)}
        onConnected={refreshData}
      />
    </div>
  );
};
