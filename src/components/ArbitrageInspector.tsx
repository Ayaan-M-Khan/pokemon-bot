import React, { useState } from 'react';
import { ArbitrageEvaluation } from '../types';
import { botApi } from '../services/api';
import { Sparkles, TrendingDown, DollarSign, Percent, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';

export const ArbitrageInspector: React.FC = () => {
  const [title, setTitle] = useState('Charizard 4/102 Holo Base Set Rare Pokemon Card NM');
  const [setName, setSetName] = useState('Base Set');
  const [price, setPrice] = useState('145.00');
  const [shipping, setShipping] = useState('4.50');
  const [minDiscount, setMinDiscount] = useState('15.0');
  const [result, setResult] = useState<ArbitrageEvaluation | null>(null);
  const [loading, setLoading] = useState(false);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const evalResult = await botApi.evaluateArbitrage(
        title,
        parseFloat(price) || 0,
        parseFloat(shipping) || 0,
        setName || undefined,
        parseFloat(minDiscount) || 15.0
      );
      setResult(evalResult);
    } finally {
      setLoading(false);
    }
  };

  const getRatingBadge = (rating: string) => {
    switch (rating) {
      case 'STRONG_SNIPE':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">🔥 STRONG SNIPE (≥30% OFF)</span>;
      case 'GOOD_DEAL':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-teal-100 text-teal-800 border border-teal-300">⚡ GOOD DEAL (≥15% OFF)</span>;
      case 'FAIR_MARKET':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-slate-100 text-slate-800 border border-slate-300">FAIR MARKET</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-rose-100 text-rose-800 border border-rose-300">⚠️ OVERPRICED</span>;
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-5 h-5 text-indigo-600" />
        <div>
          <h3 className="text-sm font-bold text-slate-900">Market Price &amp; Arbitrage Valuation Hook</h3>
          <p className="text-xs text-slate-500">
            Real-time evaluation against 7-day average TCGplayer Market &amp; PriceCharting benchmarks.
          </p>
        </div>
      </div>

      <form onSubmit={handleEvaluate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs mb-4">
        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-700 mb-1">Listing Title to Evaluate</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-hidden focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Price ($) + Ship ($)</label>
          <div className="flex gap-1.5">
            <input
              type="number"
              step="0.5"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price"
              className="w-1/2 px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono font-semibold"
            />
            <input
              type="number"
              step="0.5"
              value={shipping}
              onChange={(e) => setShipping(e.target.value)}
              placeholder="Ship"
              className="w-1/2 px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono font-semibold"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Min Discount (%)</label>
          <input
            type="number"
            step="1"
            value={minDiscount}
            onChange={(e) => setMinDiscount(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-semibold"
          />
        </div>

        <div className="flex flex-col justify-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Evaluating...' : 'Run Valuation'}
          </button>
        </div>
      </form>

      {/* Evaluation Results Card */}
      {result && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              {getRatingBadge(result.arbitrageRating)}
              {result.isBelowMarket ? (
                <span className="flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> Meets Target Snipe Criteria
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs font-bold text-rose-700">
                  <AlertCircle className="w-4 h-4" /> Filtered Out: Below Required {result.thresholdRequired}% Threshold
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-slate-400 block text-[10px]">Estimated Fair Market Value</span>
              <span className="text-base font-extrabold text-slate-900 font-mono">
                ${result.marketPrice.toFixed(2)}
              </span>
            </div>

            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-slate-400 block text-[10px]">Total Listing Cost</span>
              <span className="text-base font-extrabold text-slate-900 font-mono">
                ${result.totalPrice.toFixed(2)}
              </span>
            </div>

            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-slate-400 block text-[10px]">Calculated Discount</span>
              <span
                className={`text-base font-extrabold font-mono ${
                  result.discountPercent > 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {result.discountPercent > 0 ? `${result.discountPercent}% OFF` : `${Math.abs(result.discountPercent)}% OVER`}
              </span>
            </div>

            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <span className="text-slate-400 block text-[10px]">Estimated Spread / Margin</span>
              <span className="text-base font-extrabold text-indigo-700 font-mono">
                +${result.profitMarginUsd.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
