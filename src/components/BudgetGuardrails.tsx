import React, { useState } from 'react';
import { BotStatusResponse } from '../types';
import { Shield, ShieldAlert, AlertOctagon, DollarSign, Clock, Zap, RefreshCw, Power } from 'lucide-react';

interface BudgetGuardrailsProps {
  status: BotStatusResponse;
  onUpdateBudget: (
    dailyBudgetCap: number,
    maxDailyPurchases: number,
    autoBuy: boolean,
    dryRun: boolean,
    cooldownSeconds: number
  ) => Promise<void>;
  onEmergencyKill: () => Promise<void>;
  onResetKillswitch: () => Promise<void>;
}

export const BudgetGuardrails: React.FC<BudgetGuardrailsProps> = ({
  status,
  onUpdateBudget,
  onEmergencyKill,
  onResetKillswitch,
}) => {
  const [budgetCap, setBudgetCap] = useState(String(status.dailyBudgetCap));
  const [maxPurchases, setMaxPurchases] = useState(String(status.maxDailyPurchases));
  const [cooldown, setCooldown] = useState(String(status.cooldownRemainingSeconds || 120));
  const [autoBuy, setAutoBuy] = useState(status.enableAutoBuy);
  const [dryRun, setDryRun] = useState(status.buyDryRun);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onUpdateBudget(
        parseFloat(budgetCap) || 300.0,
        parseInt(maxPurchases, 10) || 2,
        autoBuy,
        dryRun,
        parseInt(cooldown, 10) || 120
      );
    } finally {
      setIsSaving(false);
    }
  };

  const spendPct = status.dailyBudgetCap > 0 ? Math.min(100, Math.round((status.dailySpent / status.dailyBudgetCap) * 100)) : 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
      {/* Killswitch Alert Banner if Engaged */}
      {status.killswitchEngaged && (
        <div className="bg-rose-600 text-white px-4 py-3 flex items-center justify-between gap-3 animate-pulse">
          <div className="flex items-center gap-2 text-xs font-bold">
            <AlertOctagon className="w-5 h-5 shrink-0" />
            <span>EMERGENCY KILLSWITCH ENGAGED: Auto-buy forcefully terminated and polling frozen.</span>
          </div>
          <button
            onClick={onResetKillswitch}
            className="px-3 py-1 bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold rounded shadow cursor-pointer"
          >
            Reset Killswitch
          </button>
        </div>
      )}

      <div className="p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Safety Guardrails &amp; Budget Controls</h3>
              <p className="text-xs text-slate-500">Autonomous purchasing circuit breakers and daily spend caps.</p>
            </div>
          </div>

          {/* Emergency Kill Switch Button */}
          {!status.killswitchEngaged ? (
            <button
              onClick={onEmergencyKill}
              id="emergency-killswitch-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow transition-colors cursor-pointer"
            >
              <AlertOctagon className="w-4 h-4" />
              <span>Safety Killswitch</span>
            </button>
          ) : (
            <span className="px-2.5 py-1 text-xs font-bold bg-rose-100 text-rose-800 rounded-lg">
              Killswitch Engaged
            </span>
          )}
        </div>

        {/* Live Spending Progress Bar */}
        <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 mb-5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-600 font-medium flex items-center gap-1.5">
              <span>Today's Spend:</span>
              <strong className="text-slate-900 font-mono text-sm">${status.dailySpent.toFixed(2)}</strong>
              <span className="text-slate-400">/ ${status.dailyBudgetCap.toFixed(2)} cap</span>
            </span>
            <span className={`font-bold font-mono ${spendPct >= 80 ? 'text-rose-600' : 'text-emerald-700'}`}>
              {spendPct}% Used
            </span>
          </div>

          <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                spendPct >= 90 ? 'bg-rose-600' : spendPct >= 70 ? 'bg-amber-500' : 'bg-emerald-600'
              }`}
              style={{ width: `${spendPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200/60 text-[11px]">
            <div>
              <span className="text-slate-400 block text-[10px]">Today's Purchases</span>
              <span className="font-semibold text-slate-800 font-mono">
                {status.dailyPurchases} / {status.maxDailyPurchases} items
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">Cooldown Status</span>
              <span className="font-semibold text-slate-800 font-mono">
                {status.cooldownActive ? `Active (${status.cooldownRemainingSeconds}s)` : 'Ready'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">Auto-Buy Mode</span>
              <span
                className={`font-semibold ${
                  status.enableAutoBuy ? (status.buyDryRun ? 'text-amber-700' : 'text-emerald-700') : 'text-slate-600'
                }`}
              >
                {status.enableAutoBuy ? (status.buyDryRun ? 'Simulated Dry Run' : 'LIVE ARMED') : 'Alerts Only'}
              </span>
            </div>
          </div>
        </div>

        {/* Configuration Form */}
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Daily Budget Cap ($)</label>
            <div className="relative">
              <DollarSign className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="number"
                step="10"
                value={budgetCap}
                onChange={(e) => setBudgetCap(e.target.value)}
                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold text-xs focus:outline-hidden focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Max Daily Purchases</label>
            <input
              type="number"
              min="1"
              max="20"
              value={maxPurchases}
              onChange={(e) => setMaxPurchases(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold text-xs focus:outline-hidden focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Cooldown Seconds</label>
            <div className="relative">
              <Clock className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="number"
                min="30"
                value={cooldown}
                onChange={(e) => setCooldown(e.target.value)}
                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold text-xs focus:outline-hidden focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {isSaving ? 'Applying...' : 'Apply Guardrails'}
            </button>
          </div>
        </form>

        {/* Toggles */}
        <div className="flex flex-wrap items-center gap-6 mt-4 pt-4 border-t border-slate-100 text-xs">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoBuy}
              onChange={(e) => setAutoBuy(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
            />
            <span className="font-semibold text-slate-800">Enable Tier 2 Automated Purchasing</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dryRun}
              onChange={(e) => setDryRun(e.target.checked)}
              className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500"
            />
            <span className="font-semibold text-slate-800">Dry Run Mode (Simulate without clicking final pay)</span>
          </label>
        </div>
      </div>
    </div>
  );
};
