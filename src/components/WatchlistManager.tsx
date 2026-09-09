import React, { useState } from 'react';
import { CardTarget } from '../types';
import { Plus, Edit2, Trash2, Check, X, ShieldAlert, Sparkles, Tag, DollarSign, Percent, ArrowUpRight } from 'lucide-react';

interface WatchlistManagerProps {
  targets: CardTarget[];
  onAddTarget: (target: Omit<CardTarget, 'id'>) => Promise<void>;
  onUpdateTarget: (id: string, updates: Partial<CardTarget>) => Promise<void>;
  onToggleTarget: (id: string) => Promise<void>;
  onDeleteTarget: (id: string) => Promise<void>;
  onTestArbitrage?: (target: CardTarget) => void;
}

const COMMON_CONDITIONS = ['NM', 'Near Mint', 'Mint', 'PSA 8', 'PSA 9', 'PSA 10', 'CGC 9', 'BGS 9.5', 'Pack Fresh', 'Alt Art'];
const COMMON_EXCLUSIONS = ['proxy', 'digital', 'damaged', 'replica', 'custom', 'reprint', 'oversized', 'heavy play'];

export const WatchlistManager: React.FC<WatchlistManagerProps> = ({
  targets,
  onAddTarget,
  onUpdateTarget,
  onToggleTarget,
  onDeleteTarget,
  onTestArbitrage,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<CardTarget | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [setNameVal, setSetNameVal] = useState('');
  const [maxPrice, setMaxPrice] = useState('175.00');
  const [minFeedbackPercent, setMinFeedbackPercent] = useState('98.0');
  const [minFeedbackCount, setMinFeedbackCount] = useState('25');
  const [minDiscountPercent, setMinDiscountPercent] = useState('15.0');
  const [conditionKeywords, setConditionKeywords] = useState<string[]>(['NM', 'Near Mint']);
  const [excludedKeywords, setExcludedKeywords] = useState<string[]>(['proxy', 'digital', 'damaged']);
  const [conditionInput, setConditionInput] = useState('');
  const [excludedInput, setExcludedInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openCreateModal = () => {
    setEditingTarget(null);
    setName('');
    setSetNameVal('');
    setMaxPrice('175.00');
    setMinFeedbackPercent('98.0');
    setMinFeedbackCount('25');
    setMinDiscountPercent('15.0');
    setConditionKeywords(['NM', 'Near Mint', 'PSA']);
    setExcludedKeywords(['proxy', 'digital', 'damaged', 'replica']);
    setIsModalOpen(true);
  };

  const openEditModal = (target: CardTarget) => {
    setEditingTarget(target);
    setName(target.name);
    setSetNameVal(target.setName || '');
    setMaxPrice(String(target.maxPrice));
    setMinFeedbackPercent(String(target.minSellerFeedbackPercent));
    setMinFeedbackCount(String(target.minSellerFeedbackCount));
    setMinDiscountPercent(String(target.minMarketDiscountPercent || 15.0));
    setConditionKeywords([...target.conditionKeywords]);
    setExcludedKeywords([...target.excludedKeywords]);
    setIsModalOpen(true);
  };

  const handleAddCondition = (word: string) => {
    const trimmed = word.trim();
    if (trimmed && !conditionKeywords.includes(trimmed)) {
      setConditionKeywords([...conditionKeywords, trimmed]);
    }
    setConditionInput('');
  };

  const handleRemoveCondition = (word: string) => {
    setConditionKeywords(conditionKeywords.filter((c) => c !== word));
  };

  const handleAddExclusion = (word: string) => {
    const trimmed = word.trim();
    if (trimmed && !excludedKeywords.includes(trimmed)) {
      setExcludedKeywords([...excludedKeywords, trimmed]);
    }
    setExcludedInput('');
  };

  const handleRemoveExclusion = (word: string) => {
    setExcludedKeywords(excludedKeywords.filter((e) => e !== word));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        setName: setNameVal.trim() || undefined,
        maxPrice: parseFloat(maxPrice) || 100.0,
        minSellerFeedbackPercent: parseFloat(minFeedbackPercent) || 98.0,
        minSellerFeedbackCount: parseInt(minFeedbackCount, 10) || 25,
        minMarketDiscountPercent: parseFloat(minDiscountPercent) || 15.0,
        conditionKeywords,
        excludedKeywords,
        enabled: editingTarget ? editingTarget.enabled : true,
      };

      if (editingTarget) {
        await onUpdateTarget(editingTarget.id, payload);
      } else {
        await onAddTarget(payload);
      }
      setIsModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header with Title and Add Target Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>Dynamic SQLite Target Watchlist</span>
            <span className="px-2 py-0.5 text-[10px] font-mono bg-emerald-100 text-emerald-800 rounded-full font-semibold">
              {targets.filter((t) => t.enabled).length} Active Rules
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Rules are stored in SQLite and evaluated against every newly scraped listing on eBay / TCGplayer.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          id="watchlist-add-target-btn"
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Card Target</span>
        </button>
      </div>

      {/* Target Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {targets.map((target) => (
          <div
            key={target.id}
            className={`bg-white rounded-xl border p-4 shadow-2xs transition-all flex flex-col justify-between ${
              target.enabled ? 'border-slate-200 hover:border-emerald-500/50' : 'border-slate-200/60 opacity-60 bg-slate-50/50'
            }`}
          >
            <div>
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                    {target.name}
                    {target.setName && (
                      <span className="text-[11px] font-medium text-slate-500 font-sans">
                        ({target.setName})
                      </span>
                    )}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-base font-extrabold text-emerald-700 font-mono">
                      ${target.maxPrice.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-slate-500">max total cost</span>
                  </div>
                </div>

                {/* Enable/Disable Toggle */}
                <button
                  onClick={() => onToggleTarget(target.id)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer ${
                    target.enabled
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  }`}
                  title={target.enabled ? 'Click to disable' : 'Click to enable'}
                >
                  {target.enabled ? 'Active' : 'Disabled'}
                </button>
              </div>

              {/* Guardrails / Metrics */}
              <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100 text-[11px]">
                <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <span className="text-slate-500 block text-[10px]">Min Seller Rating</span>
                  <span className="font-semibold text-slate-800">
                    {target.minSellerFeedbackPercent}% ({target.minSellerFeedbackCount}+)
                  </span>
                </div>
                <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <span className="text-slate-500 block text-[10px]">Arbitrage Threshold</span>
                  <span className="font-semibold text-emerald-700">
                    ≥ {target.minMarketDiscountPercent || 15}% under market
                  </span>
                </div>
              </div>

              {/* Condition Keywords */}
              <div className="mt-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  Required Conditions
                </span>
                <div className="flex flex-wrap gap-1">
                  {target.conditionKeywords.map((c) => (
                    <span key={c} className="px-1.5 py-0.5 text-[10px] bg-slate-100 text-slate-700 rounded font-mono">
                      {c}
                    </span>
                  ))}
                </div>
              </div>

              {/* Excluded Keywords */}
              {target.excludedKeywords.length > 0 && (
                <div className="mt-2.5">
                  <span className="text-[10px] font-semibold text-rose-500 uppercase tracking-wider block mb-1">
                    Disqualifiers
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {target.excludedKeywords.map((e) => (
                      <span key={e} className="px-1.5 py-0.5 text-[10px] bg-rose-50 text-rose-700 rounded font-mono">
                        {e}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Card Footer Actions */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              {onTestArbitrage && (
                <button
                  onClick={() => onTestArbitrage(target)}
                  className="flex items-center gap-1 text-[11px] text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Check Market Value</span>
                </button>
              )}

              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={() => openEditModal(target)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                  title="Edit target rule"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onDeleteTarget(target.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                  title="Delete target rule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Target Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingTarget ? 'Edit Card Watchlist Target' : 'Create Card Watchlist Target'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Card Name & Set */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Card Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Charizard"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Set Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={setNameVal}
                    onChange={(e) => setSetNameVal(e.target.value)}
                    placeholder="e.g. Base Set"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Max Price & Market Discount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Max Price USD ($) (Item + Shipping) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <DollarSign className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Min Market Discount (%)
                  </label>
                  <div className="relative">
                    <Percent className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="number"
                      step="1"
                      value={minDiscountPercent}
                      onChange={(e) => setMinDiscountPercent(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>
                  <span className="text-[10px] text-slate-500">Alert only if price ≤ (100 - X)% of market</span>
                </div>
              </div>

              {/* Seller Feedback Rules */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Min Seller Feedback (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={minFeedbackPercent}
                    onChange={(e) => setMinFeedbackPercent(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Min Seller Ratings Count
                  </label>
                  <input
                    type="number"
                    value={minFeedbackCount}
                    onChange={(e) => setMinFeedbackCount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Condition Keywords */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Allowed Condition Keywords
                </label>
                <div className="flex flex-wrap gap-1 mb-2">
                  {conditionKeywords.map((c) => (
                    <span
                      key={c}
                      className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-800 rounded font-mono text-[11px]"
                    >
                      <span>{c}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCondition(c)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={conditionInput}
                    onChange={(e) => setConditionInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCondition(conditionInput);
                      }
                    }}
                    placeholder="Type keyword and press enter..."
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddCondition(conditionInput)}
                    className="px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {/* Quick chip suggestions */}
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {COMMON_CONDITIONS.filter((c) => !conditionKeywords.includes(c)).slice(0, 5).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleAddCondition(c)}
                      className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded cursor-pointer"
                    >
                      + {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Excluded Keywords */}
              <div>
                <label className="block font-semibold text-rose-700 mb-1">
                  Disqualifying Keywords (Instantly Rejects Listing)
                </label>
                <div className="flex flex-wrap gap-1 mb-2">
                  {excludedKeywords.map((e) => (
                    <span
                      key={e}
                      className="flex items-center gap-1 px-2 py-0.5 bg-rose-50 text-rose-700 rounded font-mono text-[11px]"
                    >
                      <span>{e}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveExclusion(e)}
                        className="text-rose-400 hover:text-rose-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={excludedInput}
                    onChange={(e) => setExcludedInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddExclusion(excludedInput);
                      }
                    }}
                    placeholder="Type keyword and press enter..."
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddExclusion(excludedInput)}
                    className="px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-2xs cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Saving...' : editingTarget ? 'Update Target Rule' : 'Save New Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
