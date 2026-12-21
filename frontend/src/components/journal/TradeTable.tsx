import React from 'react';
import type { Trade } from '../../types/trade';
import { Button } from '../ui/Button';
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatPrice,
} from '../../utils/formatters';
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { ResultBadge, SideBadge, StrategyChip } from './TradeBadges';

interface TradeTableProps {
  trades: Trade[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  currency?: string;
  isLoading?: boolean;
  isFetching?: boolean;
  error?: string | null;
  onRetry?: () => void;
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
  currency = 'INR',
  isLoading = false,
  isFetching = false,
  error = null,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onSortChange,
  onSelectTrade,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const isBusy = isLoading || isFetching;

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
                Side {renderSortIcon('trade_type')}
              </th>
              <th
                onClick={() => onSortChange('result')}
                className="py-3 px-3 cursor-pointer group hover:text-slate-200"
              >
                Result {renderSortIcon('result')}
              </th>
              <th className="py-3 px-3">Strategy</th>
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
          <tbody className={`divide-y divide-[#1E2638]/50 font-mono ${isFetching && !isLoading ? 'opacity-70 transition-opacity' : ''}`}>
            {isLoading ? (
              <tr>
                <td colSpan={12} className="py-16 text-center text-xs text-slate-500 font-sans">
                  Loading trades ledger...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={12} className="py-14 px-4 text-center text-xs font-sans">
                  <div className="inline-flex flex-col items-center gap-2 text-rose-300">
                    <AlertCircle className="w-5 h-5 text-rose-400" aria-hidden="true" />
                    <span role="alert">{error}</span>
                    {onRetry && (
                      <Button variant="outline" size="sm" onClick={onRetry}>
                        Retry
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ) : trades.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-16 text-center text-xs text-slate-500 font-sans">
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
                    data-trade-id={trade.id}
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
                      <SideBadge tradeType={trade.trade_type} />
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <ResultBadge result={trade.result} />
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <StrategyChip strategy={trade.strategy} />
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
                      className={`py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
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
      <div className={`md:hidden divide-y divide-[#1E2638] ${isFetching && !isLoading ? 'opacity-70 transition-opacity' : ''}`}>
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading trades...</div>
        ) : error ? (
          <div className="py-12 px-4 text-center text-xs">
            <div className="inline-flex flex-col items-center gap-2 text-rose-300">
              <AlertCircle className="w-5 h-5 text-rose-400" aria-hidden="true" />
              <span role="alert">{error}</span>
              {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  Retry
                </Button>
              )}
            </div>
          </div>
        ) : trades.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No trades found.</div>
        ) : (
          trades.map((trade) => {
            const isWin = trade.net_pnl > 0;
            const isLoss = trade.net_pnl < 0;

            return (
              <div
                key={trade.id}
                data-trade-id={trade.id}
                onClick={() => onSelectTrade(trade.id)}
                className="p-3 hover:bg-[#161D2E]/60 transition cursor-pointer space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                  <div className="flex min-w-0 flex-1 basis-[7rem] items-center gap-1.5 flex-wrap">
                    <span className="min-w-0 font-bold text-slate-100 font-sans [overflow-wrap:anywhere]">
                      {trade.symbol || 'Unspecified Symbol'}
                    </span>
                    {trade.trade_type && <SideBadge tradeType={trade.trade_type} />}
                    <ResultBadge result={trade.result} />
                    {trade.strategy && <StrategyChip strategy={trade.strategy} />}
                  </div>
                  <span
                    className={`ml-auto shrink-0 max-w-full whitespace-nowrap text-right font-bold font-mono text-sm tabular-nums ${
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
                  {trade.duration_seconds !== null && trade.duration_seconds !== undefined && (
                    <span>{formatDuration(trade.duration_seconds)}</span>
                  )}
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
              disabled={isBusy}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="bg-[#161D2E] border border-[#1E2638] rounded px-1.5 py-0.5 text-slate-200 text-xs focus:outline-none disabled:opacity-50"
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
              disabled={currentPage <= 1 || isBusy}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= totalPages || isBusy}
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
