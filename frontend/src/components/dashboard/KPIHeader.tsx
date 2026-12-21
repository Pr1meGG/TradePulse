import React from 'react';
import type { AnalyticsSummary } from '../../types/analytics';
import { Skeleton } from '../ui/Skeleton';
import { formatCurrency, formatPercent, formatNumber } from '../../utils/formatters';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface KPIHeaderProps {
  summary: AnalyticsSummary | null;
  currency?: string;
  hasStartingBalance?: boolean;
  isLoading?: boolean;
}

const panelClasses = 'rounded-xl border border-[#263044] bg-[#0C111B]';
const gridClasses =
  'grid grid-cols-2 gap-px overflow-hidden rounded-t-xl bg-[#20293A] md:grid-cols-3 lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]';
const metricClasses = 'min-w-0 bg-[#0C111B] px-3 py-2.5 sm:px-4';
const primaryMetricClasses = `${metricClasses} col-span-2 lg:col-span-1`;

export const KPIHeader: React.FC<KPIHeaderProps> = ({
  summary,
  currency = 'INR',
  isLoading = false,
}) => {
  if (isLoading || !summary) {
    return (
      <section aria-label="Trading performance" aria-busy="true" className={panelClasses}>
        <div className={gridClasses}>
          <div className={`${primaryMetricClasses} space-y-2`}>
            <Skeleton className="h-3 w-28 max-w-full" />
            <Skeleton className="h-9 w-40 max-w-full" />
            <Skeleton className="h-3 w-full" />
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={`${metricClasses} ${i >= 2 ? 'col-span-2 sm:col-span-1' : ''} space-y-2`}
            >
              <Skeleton className="h-3 w-20 max-w-full" />
              <Skeleton className="h-7 w-24 max-w-full" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
        <div className="border-t border-[#20293A] p-3">
          <Skeleton className="h-4 w-full" />
        </div>
      </section>
    );
  }

  const isProfitable = summary.net_pnl > 0;
  const isLoss = summary.net_pnl < 0;
  const trailingCount =
    summary.trailing_sl_trades ??
    summary.result_breakdown?.TRAILING_SL ??
    0;

  return (
    <section aria-label="Trading performance" className={panelClasses}>
      <div className={gridClasses}>
        {/* Net P&L Hero KPI */}
        <div className={primaryMetricClasses}>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Net Realized P&amp;L</span>
            {isProfitable ? (
              <TrendingUp className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />
            ) : isLoss ? (
              <TrendingDown className="size-4 shrink-0 text-rose-400" aria-hidden="true" />
            ) : null}
          </div>
          <div
            className={`font-mono text-[clamp(1.65rem,3vw,2.25rem)] leading-tight font-bold tabular-nums tracking-tight [overflow-wrap:anywhere] ${
              isProfitable
                ? 'text-emerald-400'
                : isLoss
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          >
            {formatCurrency(summary.net_pnl, currency, true)}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-slate-400 [overflow-wrap:anywhere]">
            <span>GP: {formatCurrency(summary.gross_profit, currency)}</span>
            <span className="text-rose-400/90">
              GL: {formatCurrency(summary.gross_loss, currency)}
            </span>
          </div>
        </div>

        {/* Win Rate & Result Breakdown */}
        <div className={metricClasses}>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Win Rate</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-100">
            {formatPercent(summary.win_rate, 1)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] text-slate-400">
            <span className="text-emerald-400 font-semibold">{summary.winning_trades}W</span>
            <span>/</span>
            <span className="text-rose-400 font-semibold">{summary.losing_trades}L</span>
            {trailingCount > 0 && (
              <>
                <span>/</span>
                <span className="text-amber-400 font-semibold">{trailingCount}TSL</span>
              </>
            )}
            {summary.breakeven_trades > 0 && (
              <>
                <span>/</span>
                <span className="text-slate-500">{summary.breakeven_trades}BE</span>
              </>
            )}
          </div>
        </div>

        {/* Profit Factor */}
        <div className={metricClasses}>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Profit Factor</span>
          </div>
          <div
            className={`font-mono text-xl font-bold tabular-nums [overflow-wrap:anywhere] sm:text-2xl ${
              summary.profit_factor && summary.profit_factor >= 1.5
                ? 'text-emerald-400'
                : summary.profit_factor && summary.profit_factor >= 1.0
                ? 'text-slate-100'
                : 'text-rose-400'
            }`}
          >
            {summary.profit_factor !== null ? formatNumber(summary.profit_factor, 2) : '—'}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-slate-400 [overflow-wrap:anywhere]">
            <span>W/L Ratio:</span>
            <span className="font-semibold text-slate-300">
              {summary.win_loss_ratio !== null ? formatNumber(summary.win_loss_ratio, 2) : '—'}
            </span>
          </div>
        </div>

        {/* Expectancy */}
        <div className={`${metricClasses} col-span-2 sm:col-span-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Expectancy</span>
          </div>
          <div
            className={`font-mono text-xl font-bold tabular-nums [overflow-wrap:anywhere] sm:text-2xl lg:text-xl xl:text-2xl ${
              summary.expectancy > 0 ? 'text-emerald-400' : 'text-slate-100'
            }`}
          >
            <span className="inline-block max-w-full [overflow-wrap:anywhere]">
              {formatCurrency(summary.expectancy, currency, true)}
            </span>
            <span className="ml-1 inline-block whitespace-nowrap text-xs font-normal text-slate-400">
              / trade
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-slate-400 [overflow-wrap:anywhere]">
            <span className="text-emerald-400">+{formatCurrency(summary.avg_win, currency)}</span>
            <span className="text-rose-400">{formatCurrency(-summary.avg_loss, currency)}</span>
          </div>
        </div>

        {/* Max Drawdown */}
        <div className={`${metricClasses} col-span-2 sm:col-span-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Max Drawdown</span>
          </div>
          <div className="font-mono text-xl font-bold tabular-nums text-rose-400 [overflow-wrap:anywhere] sm:text-2xl lg:text-xl xl:text-2xl">
            {formatCurrency(summary.max_drawdown, currency)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-slate-400">
            <span>Streak: {summary.max_loss_streak}L</span>
            <span>Win Streak: {summary.max_win_streak}W</span>
          </div>
        </div>
      </div>

      {/* Compact Execution Summary Strip (no balance / return % / capital UI) */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[#20293A] px-3 py-2 text-xs sm:px-4">
        <div className="flex items-center gap-x-3 gap-y-1 text-slate-400 flex-wrap">
          <span>
            Closed Trades:{' '}
            <strong className="text-slate-100 font-mono tabular-nums">{summary.total_trades}</strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline">•</span>
          <span>
            Best:{' '}
            <strong className="text-emerald-400 font-mono tabular-nums">
              {formatCurrency(summary.best_trade, currency, true)}
            </strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline">•</span>
          <span>
            Worst:{' '}
            <strong className="text-rose-400 font-mono tabular-nums">
              {formatCurrency(summary.worst_trade, currency)}
            </strong>
          </span>
        </div>

        <span className="font-mono text-[11px] text-slate-500">
          Display: INR (₹) · en-IN
        </span>
      </div>
    </section>
  );
};
