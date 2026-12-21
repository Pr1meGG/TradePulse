import React from 'react';
import type { Trade } from '../../types/trade';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatPrice,
} from '../../utils/formatters';
import {
  ArrowUpRight,
  ArrowDownRight,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileText,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
} from 'lucide-react';

interface TradeTableProps {
  trades: Trade[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  currency?: string;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSortChange: (sortBy: string) => void;
  onSelectTrade: (tradeId: string) => void;
}

export const TradeTable: React.FC<TradeTableProps> = ({
  trades,
  totalCount,
  currentPage,
  pageSize,
  sortBy,
  sortOrder,
  currency = 'USD',
  isLoading = false,
  onPageChange,
  onPageSizeChange,
  onSortChange,
  onSelectTrade,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const renderSortIcon = (columnKey: string) => {
    if (sortBy !== columnKey) {
      return (
        <ArrowUpDown className="w-3 h-3 text-slate-600 inline ml-1 opacity-0 group-hover:opacity-100 transition" />
      );
    }
    return sortOrder === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-400 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-400 inline ml-1" />
    );
  };

  const renderTradeTypeOrResult = (trade: Trade) => {
    if (trade.trade_type) {
      return (
        <Badge variant={trade.trade_type === 'BUY' ? 'blue' : 'purple'} size="sm">
          {trade.trade_type === 'BUY' ? (
            <ArrowUpRight className="w-3 h-3" />
          ) : (
            <ArrowDownRight className="w-3 h-3" />
          )}
          <span>{trade.trade_type}</span>
        </Badge>
      );
    }

    if (trade.result === 'WIN') {
      return (
        <Badge variant="emerald" size="sm">
          <TrendingUp className="w-3 h-3" />
          <span>Win</span>
        </Badge>
      );
    }
    if (trade.result === 'LOSS') {
      return (
        <Badge variant="rose" size="sm">
          <TrendingDown className="w-3 h-3" />
          <span>Loss</span>
        </Badge>
      );
    }
    if (trade.result === 'TRAILING_SL') {
      return (
        <Badge variant="amber" size="sm">
          <ShieldAlert className="w-3 h-3" />
          <span>Trailing SL</span>
        </Badge>
      );
    }

    return <span className="text-slate-500 font-mono">—</span>;
  };

  return (
    <div className="bg-[#0F1420] border border-[#1E2638] rounded-xl overflow-hidden shadow-sm">
      {/* Table view for md+ screens */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase tracking-wider bg-[#0A0E17]/60 select-none">
              <th
                onClick={() => onSortChange('ticket')}
                className="py-3 px-3 cursor-pointer group hover:text-slate-200"
              >
                Ticket {renderSortIcon('ticket')}
              </th>
              <th
                onClick={() => onSortChange('symbol')}
                className="py-3 px-3 cursor-pointer group hover:text-slate-200"
              >
                Symbol {renderSortIcon('symbol')}
              </th>
              <th
                onClick={() => onSortChange('trade_type')}
                className="py-3 px-3 cursor-pointer group hover:text-slate-200"
              >
                Type / Result {renderSortIcon('trade_type')}
              </th>
              <th
                onClick={() => onSortChange('quantity')}
                className="py-3 px-3 text-right cursor-pointer group hover:text-slate-200"
              >
                Lots {renderSortIcon('quantity')}
              </th>
              <th className="py-3 px-3 text-right">Open Price</th>
              <th className="py-3 px-3 text-right">Close Price</th>
              <th
                onClick={() => onSortChange('close_time')}
                className="py-3 px-3 cursor-pointer group hover:text-slate-200"
              >
                Close Time {renderSortIcon('close_time')}
              </th>
              <th
                onClick={() => onSortChange('duration_seconds')}
                className="py-3 px-3 text-right cursor-pointer group hover:text-slate-200"
              >
                Duration {renderSortIcon('duration_seconds')}
              </th>
              <th
                onClick={() => onSortChange('net_pnl')}
                className="py-3 px-3 text-right cursor-pointer group hover:text-slate-200"
              >
                Net P&L {renderSortIcon('net_pnl')}
              </th>
              <th className="py-3 px-3">Notes & Tags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2638]/50 font-mono">
            {isLoading ? (
              <tr>
                <td colSpan={10} className="py-16 text-center text-xs text-slate-500 font-sans">
                  Loading trades ledger...
                </td>
              </tr>
            ) : trades.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-16 text-center text-xs text-slate-500 font-sans">
                  No matching trade records found.
                </td>
              </tr>
            ) : (
              trades.map((trade) => {
                const isWin = trade.net_pnl > 0;
                const isLoss = trade.net_pnl < 0;
                const hasNotes = Boolean(trade.annotation?.notes);

                return (
                  <tr
                    key={trade.id}
                    onClick={() => onSelectTrade(trade.id)}
                    className="hover:bg-[#161D2E]/80 transition cursor-pointer text-slate-300"
                  >
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                      <div className="flex items-center gap-1.5">
                        {trade.source === 'MANUAL' && (
                          <span className="px-1 py-0.2 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[9px] font-sans font-medium">
                            MANUAL
                          </span>
                        )}
                        <span>{trade.ticket}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-100 font-sans">
                      {trade.symbol || <span className="text-slate-500 font-mono">—</span>}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      {renderTradeTypeOrResult(trade)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-200">
                      {trade.quantity !== null && trade.quantity !== undefined
                        ? trade.quantity
                        : <span className="text-slate-500">—</span>}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {formatPrice(trade.open_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {formatPrice(trade.close_price)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 text-[11px] font-sans whitespace-nowrap">
                      {formatDateTime(trade.close_time)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400 text-[11px]">
                      {formatDuration(trade.duration_seconds)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                        isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    >
                      {formatCurrency(trade.net_pnl, currency, true)}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {hasNotes && (
                          <span
                            title={trade.annotation?.notes || ''}
                            className="p-1 rounded bg-[#161D2E] text-blue-400 border border-[#1E2638] flex items-center gap-1 text-[11px]"
                          >
                            <FileText className="w-3 h-3" />
                            <span className="truncate max-w-[120px] text-slate-300">
                              {trade.annotation?.notes}
                            </span>
                          </span>
                        )}
                        {trade.tags?.map((tag) => (
                          <span
                            key={tag.id}
                            className="px-1.5 py-0.5 rounded text-[10px] border border-slate-700"
                            style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                          >
                            {tag.name}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View for small screens */}
      <div className="md:hidden divide-y divide-[#1E2638]">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading trades...</div>
        ) : trades.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No trades found.</div>
        ) : (
          trades.map((trade) => {
            const isWin = trade.net_pnl > 0;
            const isLoss = trade.net_pnl < 0;

            return (
              <div
                key={trade.id}
                onClick={() => onSelectTrade(trade.id)}
                className="p-3 hover:bg-[#161D2E]/60 transition cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-100 font-sans">
                      {trade.symbol || 'Unspecified Symbol'}
                    </span>
                    {renderTradeTypeOrResult(trade)}
                  </div>
                  <span
                    className={`font-bold font-mono text-sm tabular-nums ${
                      isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {formatCurrency(trade.net_pnl, currency, true)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                  <span>
                    #{trade.ticket}{' '}
                    {trade.quantity !== null && trade.quantity !== undefined
                      ? `• ${trade.quantity} lots`
                      : '• Manual'}
                  </span>
                  <span>{formatDuration(trade.duration_seconds)}</span>
                </div>

                {trade.annotation?.notes && (
                  <p className="text-[11px] text-slate-400 italic line-clamp-1 bg-[#0A0E17] p-1.5 rounded border border-[#1E2638]">
                    "{trade.annotation.notes}"
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{formatDateTime(trade.close_time)}</span>
                  <div className="flex items-center gap-1">
                    {trade.tags?.slice(0, 2).map((tag) => (
                      <span
                        key={tag.id}
                        className="px-1.5 py-0.2 rounded text-[9px]"
                        style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                      >
                        {tag.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-[#0A0E17]/80 border-t border-[#1E2638] text-xs">
        <div className="flex items-center gap-2 text-slate-400">
          <span>
            Showing <strong className="text-slate-200">{trades.length}</strong> of{' '}
            <strong className="text-slate-200">{totalCount}</strong> trades
          </span>
          <span className="text-slate-600">|</span>
          <div className="flex items-center gap-1">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="bg-[#161D2E] border border-[#1E2638] rounded px-1.5 py-0.5 text-slate-200 text-xs focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-xs">
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage <= 1 || isLoading}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= totalPages || isLoading}
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
