import React, { useEffect, useRef } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Trade } from '../../types/trade';
import { Button } from '../ui/Button';
import { Pnl } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { formatDay, formatDuration, formatPrice, formatTime, oneLine } from '../../utils/formatters';
import { Blank, ResultBadge, SideBadge, StrategyChip, TagChip } from './TradeBadges';

interface TradeTableProps {
  /** A narrow list, for beside an open trade. */
  compact?: boolean;
  selectedId?: string | null;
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

interface Column {
  label: string;
  sortKey?: string;
  align?: 'right';
  /** Takes the width the other columns leave. */
  grows?: boolean;
  /** Left out while no trade on the page has a value, unless the list is sorted by it. */
  isFilled?: (trade: Trade) => boolean;
  render: (trade: Trade) => React.ReactNode;
}

const COLUMNS: Column[] = [
  {
    label: 'Closed',
    sortKey: 'close_time',
    render: (trade) => (
      <span className="num whitespace-nowrap">
        <span className="text-ink">{formatDay(trade.close_time, true)}</span>{' '}
        <span className="text-muted">{formatTime(trade.close_time)}</span>
      </span>
    ),
  },
  {
    label: 'Symbol',
    sortKey: 'symbol',
    isFilled: (trade) => !!trade.symbol,
    render: (trade) =>
      trade.symbol ? <span className="font-semibold text-ink">{trade.symbol}</span> : <Blank />,
  },
  {
    label: 'Side',
    sortKey: 'trade_type',
    render: (trade) => <SideBadge tradeType={trade.trade_type} />,
  },
  {
    label: 'Lots',
    sortKey: 'quantity',
    isFilled: (trade) => trade.quantity != null,
    align: 'right',
    render: (trade) => trade.quantity ?? <Blank />,
  },
  {
    label: 'Strategy',
    isFilled: (trade) => !!trade.strategy,
    render: (trade) => <StrategyChip strategy={trade.strategy} />,
  },
  {
    label: 'Exit',
    sortKey: 'result',
    render: (trade) => <ResultBadge result={trade.result} />,
  },
];

/** Broker-only columns. Hidden when every trade on the page was logged by hand. */
const EXECUTION_COLUMNS: Column[] = [
  { label: 'Open price', align: 'right', render: (trade) => formatPrice(trade.open_price) },
  { label: 'Close price', align: 'right', render: (trade) => formatPrice(trade.close_price) },
  {
    label: 'Held for',
    sortKey: 'duration_seconds',
    align: 'right',
    render: (trade) => formatDuration(trade.duration_seconds),
  },
];

const CLOSING_COLUMNS: Column[] = [
  {
    label: 'Notes and tags',
    grows: true,
    render: (trade) => (
      <span className="flex min-w-40 items-center gap-1.5">
        {trade.tags?.map((tag) => <TagChip key={tag.id} tag={tag} />)}
        {trade.annotation?.notes && (
          <span className="truncate text-muted" title={trade.annotation.notes}>
            {oneLine(trade.annotation.notes)}
          </span>
        )}
      </span>
    ),
  },
  {
    label: 'Net P&L',
    sortKey: 'net_pnl',
    align: 'right',
    render: (trade) => <Pnl value={trade.net_pnl} className="font-semibold" />,
  },
];

export const TradeTable: React.FC<TradeTableProps> = ({
  compact = false,
  selectedId = null,
  trades,
  totalCount,
  currentPage,
  pageSize,
  sortBy,
  sortOrder,
  isLoading = false,
  isFetching = false,
  error = null,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onSortChange,
  onSelectTrade,
}) => {
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (compact) listRef.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
  }, [compact, selectedId]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const isBusy = isLoading || isFetching;
  const hasExecution = trades.some(
    (trade) =>
      trade.open_price != null || trade.close_price != null || trade.duration_seconds != null
  );
  const columns = [...COLUMNS, ...(hasExecution ? EXECUTION_COLUMNS : []), ...CLOSING_COLUMNS].filter(
    ({ isFilled, sortKey }) => !isFilled || sortKey === sortBy || trades.some(isFilled)
  );

  const openOnKey = (event: React.KeyboardEvent, tradeId: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelectTrade(tradeId);
  };

  const placeholder = isLoading ? (
    <div className="space-y-3 p-5">
      <p role="status" className="text-sm text-ink-2">Loading trades…</p>
      {Array.from({ length: 8 }, (_, row) => (
        <Skeleton key={row} className="h-8 w-full" />
      ))}
    </div>
  ) : error ? (
    <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
      <AlertCircle className="size-6 text-loss" aria-hidden="true" />
      <p role="alert" className="text-sm text-ink">
        {error}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  ) : trades.length === 0 ? (
    <div className="px-5 py-16 text-center text-sm">
      <p className="font-semibold text-ink">No matching trade records found.</p>
      <p className="mt-1 text-muted">Remove a filter or widen the dates.</p>
    </div>
  ) : null;

  return (
    <div className={`card overflow-hidden rounded-xl bg-surface ${compact ? 'flex min-h-0 w-88 shrink-0 flex-col' : 'panel'}`}>
      {/* Headers stay put while loading, so changing a filter does not move the page. */}
      {placeholder && !isLoading ? <div className="panel-body">{placeholder}</div> : (
        <div className={`panel-body transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          <div className={compact ? 'hidden' : 'hidden overflow-x-auto md:block fit:overflow-x-visible'}>
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr className="shadow-[inset_0_-1px_var(--rule)] text-left text-xs text-muted">
                  {columns.map(({ label, sortKey, align }) => {
                    const isSorted = sortKey !== undefined && sortBy === sortKey;
                    const SortIcon = sortOrder === 'asc' ? ArrowUp : ArrowDown;
                    return (
                      <th
                        key={label}
                        scope="col"
                        aria-sort={
                          isSorted ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined
                        }
                        className={`whitespace-nowrap px-3 py-1.5 font-medium first:pl-5 ${
                          align === 'right' ? 'text-right' : ''
                        }`}
                      >
                        {sortKey ? (
                          <button
                            type="button"
                            onClick={() => onSortChange(sortKey)}
                            className={`-mx-1.5 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-hover hover:text-ink ${
                              isSorted ? 'font-semibold text-ink' : ''
                            }`}
                          >
                            {label}
                            {isSorted && <SortIcon className="size-3.5" aria-hidden="true" />}
                          </button>
                        ) : (
                          label
                        )}
                      </th>
                    );
                  })}
                  <th scope="col" className="w-10">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {trades.map((trade) => (
                  <tr
                    key={trade.id}
                    data-trade-id={trade.id}
                    tabIndex={0}
                    onClick={() => onSelectTrade(trade.id)}
                    onKeyDown={(event) => openOnKey(event, trade.id)}
                    className="group cursor-pointer outline-offset-[-2px] transition-colors duration-100 hover:bg-hover"
                  >
                    {columns.map(({ label, align, grows, render }) => (
                      <td
                        key={label}
                        className={`px-3 py-2.5 first:pl-5 ${
                          align === 'right' ? 'num text-right' : ''
                        } ${grows ? 'w-full max-w-0' : 'whitespace-nowrap'}`}
                      >
                        {render(trade)}
                      </td>
                    ))}
                    <td className="pr-4">
                      <ChevronRight
                        className="size-4 text-muted transition-[color,translate] group-hover:translate-x-0.5 group-hover:text-ink"
                        aria-hidden="true"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul ref={listRef} className={`divide-y divide-rule ${compact ? '' : 'md:hidden'}`}>
            {trades.map((trade) => (
              <li key={trade.id}>
                <button
                  type="button"
                  data-trade-id={trade.id}
                  onClick={() => onSelectTrade(trade.id)}
                  aria-current={compact && trade.id === selectedId ? 'true' : undefined}
                  className="block w-full px-4 py-3 text-left outline-offset-[-2px] transition-colors hover:bg-hover aria-[current]:bg-accent-soft aria-[current]:shadow-[inset_3px_0_0_var(--accent)]"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">
                      {trade.symbol || formatDay(trade.close_time, true)}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Pnl value={trade.net_pnl} className="font-semibold" />
                      {!compact && <ChevronRight className="size-4 text-muted" aria-hidden="true" />}
                    </span>
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {trade.trade_type && <SideBadge tradeType={trade.trade_type} />}
                    <ResultBadge result={trade.result} />
                    {trade.strategy && <StrategyChip strategy={trade.strategy} />}
                    {trade.tags?.slice(0, 2).map((tag) => <TagChip key={tag.id} tag={tag} />)}
                  </span>
                  <span className="num mt-1.5 block text-xs text-muted">
                    {trade.symbol && `${formatDay(trade.close_time, true)} `}{formatTime(trade.close_time)}
                    {trade.quantity != null && `, ${trade.quantity} ${trade.quantity === 1 ? 'lot' : 'lots'}`}
                    {trade.duration_seconds != null &&
                      `, held ${formatDuration(trade.duration_seconds)}`}
                  </span>
                  {trade.annotation?.notes && (
                    <span className="mt-1 line-clamp-2 text-xs text-muted">
                      {oneLine(trade.annotation.notes)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-rule px-4 py-3 text-sm text-muted sm:px-5">
        <div className="num flex flex-wrap items-center gap-x-5 gap-y-2">
          <span>
            Showing <strong className="font-semibold text-ink">{trades.length}</strong> of{' '}
            <strong className="font-semibold text-ink">{totalCount}</strong>
          </span>
          <label className={compact ? 'hidden' : 'flex items-center gap-2'}>
            Rows
            <select
              value={pageSize}
              disabled={isBusy}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="field w-auto py-1"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="num flex items-center gap-2">
          <span>
            Page {currentPage} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="w-9 px-0"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1 || isBusy}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-9 px-0"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages || isBusy}
            aria-label="Next page"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};
