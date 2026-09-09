import React, { useState } from 'react';
import { TelemetryEvent } from '../types';
import { Terminal, Play, Pause, Trash2, Filter, AlertTriangle, CheckCircle, Info, Zap } from 'lucide-react';

interface LiveTerminalProps {
  events: TelemetryEvent[];
  isPaused: boolean;
  onTogglePause: () => void;
  onClear: () => void;
  onInjectTestEvent?: () => void;
}

export const LiveTerminal: React.FC<LiveTerminalProps> = ({
  events,
  isPaused,
  onTogglePause,
  onClear,
  onInjectTestEvent,
}) => {
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedEventId, setExpandedEventId] = useState<number | null>(null);

  const filteredEvents = events.filter((e) => {
    if (stageFilter !== 'ALL' && e.stage !== stageFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchMsg = e.message.toLowerCase().includes(q);
      const matchType = e.eventType.toLowerCase().includes(q);
      const matchStage = e.stage.toLowerCase().includes(q);
      return matchMsg || matchType || matchStage;
    }
    return true;
  });

  const getStageBadge = (stage: string) => {
    switch (stage) {
      case 'POLLER':
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-sky-900/60 text-sky-300 border border-sky-700/40">POLL</span>;
      case 'DEDUPLICATION':
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-purple-900/60 text-purple-300 border border-purple-700/40">DEDUP</span>;
      case 'EVALUATION':
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-amber-900/60 text-amber-300 border border-amber-700/40">EVAL</span>;
      case 'ARBITRAGE':
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-indigo-900/60 text-indigo-300 border border-indigo-700/40">ARBITRAGE</span>;
      case 'TIER_1_ALERT':
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-emerald-900/60 text-emerald-300 border border-emerald-700/40">ALERT</span>;
      case 'TIER_2_BUY':
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-rose-900/60 text-rose-300 border border-rose-700/40">CHECKOUT</span>;
      default:
        return <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-slate-800 text-slate-300 border border-slate-700">{stage}</span>;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />;
      case 'error':
        return <Zap className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />;
      default:
        return <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />;
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex flex-col h-[520px]">
      {/* Terminal Titlebar */}
      <div className="bg-slate-900/90 border-b border-slate-800/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex space-x-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
          </div>
          <div className="flex items-center gap-2 ml-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-mono font-semibold text-slate-200">
              Live WebSocket Stream (/ws/live-feed)
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-full bg-slate-800 text-slate-400">
              {filteredEvents.length} events
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePause}
            id="terminal-pause-toggle"
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
              isPaused
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{isPaused ? 'Resume Stream' : 'Pause Stream'}</span>
          </button>

          {onInjectTestEvent && (
            <button
              onClick={onInjectTestEvent}
              id="terminal-inject-test-event"
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/40 hover:bg-emerald-900/60 transition-colors cursor-pointer"
            >
              <Zap className="w-3 h-3" />
              <span>Simulate Snipe</span>
            </button>
          )}

          <button
            onClick={onClear}
            id="terminal-clear-logs"
            className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 transition-colors cursor-pointer"
            title="Clear live log view"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="bg-slate-900/40 border-b border-slate-800/60 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
          <Filter className="w-3 h-3 text-slate-400 shrink-0 mr-1" />
          {['ALL', 'POLLER', 'DEDUPLICATION', 'EVALUATION', 'ARBITRAGE', 'TIER_1_ALERT', 'TIER_2_BUY'].map((stage) => (
            <button
              key={stage}
              onClick={() => setStageFilter(stage)}
              className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer transition-colors shrink-0 ${
                stageFilter === stage
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {stage === 'ALL' ? 'ALL' : stage.replace('TIER_', '')}
            </button>
          ))}
        </div>

        <input
          type="text"
          placeholder="Filter logs..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-slate-950 border border-slate-800 text-slate-300 text-[11px] font-mono px-2.5 py-1 rounded w-36 sm:w-44 focus:outline-hidden focus:border-emerald-500"
        />
      </div>

      {/* Terminal Output Log Area */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 font-mono text-[11px] leading-relaxed select-text">
        {filteredEvents.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 text-center py-12">
            <Terminal className="w-8 h-8 mb-2 opacity-40" />
            <p>No telemetry events in current stream buffer.</p>
            <p className="text-[10px] text-slate-600 mt-1">Events will stream automatically when the poller runs.</p>
          </div>
        ) : (
          filteredEvents.map((evt) => {
            const timeStr = new Date(evt.timestamp).toLocaleTimeString();
            const isExpanded = expandedEventId === evt.id;

            return (
              <div
                key={evt.id}
                className="group border border-transparent hover:border-slate-800/80 hover:bg-slate-900/50 rounded px-2 py-1 transition-colors"
              >
                <div className="flex items-start gap-2">
                  <span className="text-slate-500 shrink-0 text-[10px] pt-0.5">{timeStr}</span>
                  {getStatusIcon(evt.status)}
                  <div className="shrink-0">{getStageBadge(evt.stage)}</div>
                  <span className="text-[10px] text-slate-400 font-semibold shrink-0 uppercase tracking-wider">
                    [{evt.eventType}]
                  </span>
                  <p className="text-slate-200 flex-1 break-words font-sans text-xs">
                    {evt.message}
                  </p>
                  {evt.data && (
                    <button
                      onClick={() => setExpandedEventId(isExpanded ? null : evt.id)}
                      className="text-[10px] text-emerald-400/80 hover:text-emerald-300 shrink-0 underline cursor-pointer"
                    >
                      {isExpanded ? 'Hide Data' : 'Inspect JSON'}
                    </button>
                  )}
                </div>

                {/* Inspectable JSON Metadata Tray */}
                {isExpanded && evt.data && (
                  <div className="mt-1.5 ml-6 p-2 bg-slate-950 border border-slate-800 rounded text-[10px] text-emerald-300/90 overflow-x-auto">
                    <pre>{JSON.stringify(evt.data, null, 2)}</pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Terminal Status Bar */}
      <div className="bg-slate-900/90 border-t border-slate-800/80 px-4 py-1.5 flex items-center justify-between text-[11px] font-mono text-slate-400">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Live feed active • Jitter polling ~12-24s</span>
        </div>
        <div className="text-slate-500 text-[10px]">
          Press 'Inspect JSON' on any event to view structured listing metadata
        </div>
      </div>
    </div>
  );
};
