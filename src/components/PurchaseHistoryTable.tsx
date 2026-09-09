import React, { useState } from 'react';
import { PurchaseItem } from '../types';
import { ShoppingBag, ExternalLink, ShieldCheck, AlertCircle, Clock, Search, Filter, Sparkles, CheckCircle2 } from 'lucide-react';

interface PurchaseHistoryTableProps {
  purchases: PurchaseItem[];
  onRefresh?: () => void;
}

export const PurchaseHistoryTable: React.FC<PurchaseHistoryTableProps> = ({ purchases, onRefresh }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filtered = purchases.filter((item) => {
    const matchesSearch =
      item.card_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.title && item.title.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3 h-3" />
            <span>PURCHASED</span>
          </span>
        );
      case 'SIMULATED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">
            <Sparkles className="w-3 h-3" />
            <span>DRY-RUN (SIMULATED)</span>
          </span>
        );
      case 'SKIPPED_BUDGET':
      case 'SKIPPED_BUDGET_CAP':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
            <AlertCircle className="w-3 h-3" />
            <span>SKIPPED (BUDGET CAP)</span>
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
            <AlertCircle className="w-3 h-3" />
            <span>FAILED</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
            <span>{status}</span>
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
      {/* Table Header & Controls */}
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-emerald-600" />
            <span>SQLite Purchase History &amp; Checkout Audit Log</span>
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded-full">
              {purchases.length} Total Records
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Every simulated checkout and live purchase is recorded in the OCI SQLite database with timestamps, price paid, and seller verification ratings.
          </p>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search card name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-900 w-44"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-emerald-500 text-slate-700 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">Live Purchases</option>
            <option value="SIMULATED">Simulated Dry-Runs</option>
            <option value="SKIPPED_BUDGET">Budget Skipped</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Card Name</th>
              <th className="py-3 px-4">Price Paid</th>
              <th className="py-3 px-4">Seller Rating</th>
              <th className="py-3 px-4">Order Status</th>
              <th className="py-3 px-4 text-right">Listing Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  <Clock className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                  <p className="text-xs">No purchase records found matching current criteria.</p>
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const dateStr = item.timestamp
                  ? new Date(item.timestamp).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })
                  : 'Just now';

                return (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Timestamp */}
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {dateStr}
                    </td>

                    {/* Card Name */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 line-clamp-1 max-w-xs">
                        {item.card_name}
                      </div>
                      {item.title && item.title !== item.card_name && (
                        <div className="text-[11px] text-slate-500 truncate max-w-xs">
                          {item.title}
                        </div>
                      )}
                    </td>

                    {/* Price Paid */}
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      ${Number(item.price_paid).toFixed(2)}
                    </td>

                    {/* Seller Rating */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 font-mono text-emerald-700 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{item.seller_rating}%</span>
                      </div>
                    </td>

                    {/* Order Status */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getStatusBadge(item.status)}
                    </td>

                    {/* Direct Listing Link */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {item.listing_url ? (
                        <a
                          href={item.listing_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-medium hover:underline text-[11px]"
                        >
                          <span>View Listing</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400 text-[11px]">N/A</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
