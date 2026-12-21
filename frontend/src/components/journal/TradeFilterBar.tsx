import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { tagsApi } from '../../api/tagsApi';
import type { TradeFilterState } from '../../types/trade';
import { Button } from '../ui/Button';
import {
  Search,
  Download,
  RotateCcw,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Filter,
} from 'lucide-react';

interface TradeFilterBarProps {
  accountId: string;
  filters: TradeFilterState;
  onFilterChange: (updates: Partial<TradeFilterState>) => void;
  onResetFilters: () => void;
  onExportCsv: () => void;
  isExporting?: boolean;
}

export const TradeFilterBar: React.FC<TradeFilterBarProps> = ({
  accountId,
  filters,
  onFilterChange,
  onResetFilters,
  onExportCsv,
  isExporting = false,
}) => {
  const { data: tags = [] } = useQuery({
    queryKey: ['tags', accountId],
    queryFn: () => tagsApi.getTags(accountId),
    enabled: !!accountId,
  });

  const datePresets = [
    { label: 'All', value: 'ALL' },
    { label: '7D', value: '7D' },
    { label: '30D', value: '30D' },
    { label: '90D', value: '90D' },
    { label: 'YTD', value: 'YTD' },
  ];

  const handlePresetDate = (preset: string) => {
    const now = new Date();
    let start_date: string | undefined = undefined;
    const end_date: string | undefined = now.toISOString();

    if (preset === '7D') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      start_date = d.toISOString();
    } else if (preset === '30D') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      start_date = d.toISOString();
    } else if (preset === '90D') {
      const d = new Date();
      d.setDate(d.getDate() - 90);
      start_date = d.toISOString();
    } else if (preset === 'YTD') {
      start_date = new Date(now.getFullYear(), 0, 1).toISOString();
    } else if (preset === 'ALL') {
      start_date = undefined;
    }

    onFilterChange({ start_date, end_date: start_date ? end_date : undefined, page: 1 });
  };

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.symbol ||
      filters.trade_type ||
      filters.outcome ||
      filters.tag_id ||
      filters.start_date
  );

  return (
    <div className="space-y-3 bg-[#0F1420] p-4 rounded-xl border border-[#1E2638] shadow-sm">
      {/* Top row: Search, Date Presets, Export & Reset */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search input */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search ticket, symbol, notes..."
            value={filters.search || ''}
            onChange={(e) => onFilterChange({ search: e.target.value || undefined, page: 1 })}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#080B11] border border-[#1E2638] rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 font-sans"
          />
        </div>

        {/* Date Presets */}
        <div className="flex items-center gap-1 bg-[#080B11] p-1 rounded-lg border border-[#1E2638] text-xs">
          {datePresets.map((p) => (
            <button
              key={p.value}
              onClick={() => handlePresetDate(p.value)}
              className="px-2.5 py-1 rounded-md text-slate-400 hover:text-slate-100 transition text-[11px] font-medium"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={onResetFilters}>
              <RotateCcw className="w-3.5 h-3.5 mr-1" />
              <span>Reset</span>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onExportCsv} disabled={isExporting}>
            <Download className="w-3.5 h-3.5 mr-1.5 text-blue-400" />
            <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
          </Button>
        </div>
      </div>

      {/* Bottom Filter Controls: Symbol, Type, Outcome, Tags */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1E2638]/70 text-xs">
        <div className="flex items-center gap-1.5 text-slate-400 font-medium text-[11px] mr-1">
          <Filter className="w-3.5 h-3.5" />
          <span>Filters:</span>
        </div>

        {/* Direction Toggle */}
        <div className="flex items-center gap-0.5 bg-[#080B11] p-0.5 rounded-lg border border-[#1E2638]">
          <button
            onClick={() => onFilterChange({ trade_type: undefined, page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium transition ${
              !filters.trade_type ? 'bg-[#161D2E] text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Types
          </button>
          <button
            onClick={() => onFilterChange({ trade_type: 'BUY', page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium transition ${
              filters.trade_type === 'BUY'
                ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            BUY
          </button>
          <button
            onClick={() => onFilterChange({ trade_type: 'SELL', page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium transition ${
              filters.trade_type === 'SELL'
                ? 'bg-purple-600/30 text-purple-400 border border-purple-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            SELL
          </button>
        </div>

        {/* Outcome Toggle */}
        <div className="flex items-center gap-0.5 bg-[#080B11] p-0.5 rounded-lg border border-[#1E2638]">
          <button
            onClick={() => onFilterChange({ outcome: undefined, page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium transition ${
              !filters.outcome ? 'bg-[#161D2E] text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Results
          </button>
          <button
            onClick={() => onFilterChange({ outcome: 'WIN', page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition ${
              filters.outcome === 'WIN'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span>Wins</span>
          </button>
          <button
            onClick={() => onFilterChange({ outcome: 'LOSS', page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition ${
              filters.outcome === 'LOSS'
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <XCircle className="w-3 h-3 text-rose-400" />
            <span>Losses</span>
          </button>
          <button
            onClick={() => onFilterChange({ outcome: 'BREAKEVEN', page: 1 })}
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition ${
              filters.outcome === 'BREAKEVEN'
                ? 'bg-slate-700/40 text-slate-300 border border-slate-600'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MinusCircle className="w-3 h-3 text-slate-400" />
            <span>BE</span>
          </button>
        </div>

        {/* Tags dropdown */}
        {tags.length > 0 && (
          <div className="flex items-center">
            <select
              value={filters.tag_id || ''}
              onChange={(e) => onFilterChange({ tag_id: e.target.value || undefined, page: 1 })}
              className="bg-[#080B11] border border-[#1E2638] rounded-lg px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  🏷️ {t.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
};
