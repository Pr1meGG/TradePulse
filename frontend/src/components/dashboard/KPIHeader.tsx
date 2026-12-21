import React from 'react';
import type { AnalyticsSummary } from '../../types/analytics';
import { Card } from '../ui/Card';
import { Skeleton } from '../ui/Skeleton';
import { formatCurrency, formatPercent, formatNumber } from '../../utils/formatters';
import { useAccountStore } from '../../stores/useAccountStore';
import {
  TrendingUp,
  TrendingDown,
  Target,
  Percent,
  Flame,
  ArrowDownRight,
  ShieldAlert,
  Wallet,
} from 'lucide-react';

interface KPIHeaderProps {
  summary: AnalyticsSummary | null;
  currency?: string;
  hasStartingBalance?: boolean;
  isLoading?: boolean;
}

export const KPIHeader: React.FC<KPIHeaderProps> = ({
  summary,
  currency = 'USD',
  hasStartingBalance = false,
  isLoading = false,
}) => {
  const { setCapitalEventsModalOpen } = useAccountStore();

  if (isLoading || !summary) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-3 w-full" />
            </Card>
          ))}
        </div>
        <Card className="p-3">
          <Skeleton className="h-5 w-full" />
        </Card>
      </div>
    );
  }

  const isProfitable = summary.net_pnl > 0;
  const isLoss = summary.net_pnl < 0;
  const capitalAdded = summary.total_capital_added ?? 0;
  const trailingCount =
    summary.trailing_sl_trades ??
    summary.result_breakdown?.TRAILING_SL ??
    0;

  return (
    <div className="space-y-3">
      {/* Top Main Financial HUD */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {/* Net P&L */}
        <Card className="col-span-2 md:col-span-1 border-l-4 border-l-indigo-500 bg-[#0F1420]">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Net Realized P&L</span>
            {isProfitable ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : isLoss ? (
              <TrendingDown className="w-4 h-4 text-rose-400" />
            ) : null}
          </div>
          <div
            className={`text-2xl lg:text-3xl font-bold font-mono tracking-tight ${
              isProfitable
                ? 'text-emerald-400'
                : isLoss
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          >
            {formatCurrency(summary.net_pnl, currency, true)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-[#1E2638] font-mono">
            <span>GP: {formatCurrency(summary.gross_profit, currency)}</span>
            <span className="text-rose-400/90">
              GL: {formatCurrency(summary.gross_loss, currency)}
            </span>
          </div>
        </Card>

        {/* Win Rate & Result Breakdown */}
        <Card>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Win Rate</span>
            <Percent className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-100">
            {formatPercent(summary.win_rate, 1)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-[#1E2638] font-mono">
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
        </Card>

        {/* Profit Factor */}
        <Card>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Profit Factor</span>
            <Target className="w-4 h-4 text-purple-400" />
          </div>
          <div
            className={`text-2xl font-bold font-mono ${
              summary.profit_factor && summary.profit_factor >= 1.5
                ? 'text-emerald-400'
                : summary.profit_factor && summary.profit_factor >= 1.0
                ? 'text-slate-100'
                : 'text-rose-400'
            }`}
          >
            {summary.profit_factor !== null ? formatNumber(summary.profit_factor, 2) : '—'}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-[#1E2638] font-mono">
            <span>W/L Ratio:</span>
            <span className="font-semibold text-slate-300">
              {summary.win_loss_ratio !== null ? formatNumber(summary.win_loss_ratio, 2) : '—'}
            </span>
          </div>
        </Card>

        {/* Expectancy */}
        <Card>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Expectancy</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div
            className={`text-2xl font-bold font-mono ${
              summary.expectancy > 0 ? 'text-emerald-400' : 'text-slate-100'
            }`}
          >
            {formatCurrency(summary.expectancy, currency, true)}
            <span className="text-xs font-normal text-slate-400 ml-1">/ trade</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-[#1E2638] font-mono">
            <span className="text-emerald-400">+{formatCurrency(summary.avg_win, currency)}</span>
            <span className="text-rose-400">{formatCurrency(-summary.avg_loss, currency)}</span>
          </div>
        </Card>

        {/* Max Drawdown */}
        <Card className="col-span-2 md:col-span-4 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold">Max Drawdown</span>
            <ArrowDownRight className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-rose-400">
            {formatCurrency(summary.max_drawdown, currency)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-[#1E2638] font-mono">
            <span>Streak: {summary.max_loss_streak}L</span>
            <span>Win Streak: {summary.max_win_streak}W</span>
          </div>
        </Card>
      </div>

      {/* Account Equity & Capital Movements Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#0A0E17] border border-[#1E2638] text-xs">
        <div className="flex items-center gap-3 text-slate-400 flex-wrap">
          <span>
            Closed Trades:{' '}
            <strong className="text-slate-100 font-mono">{summary.total_trades}</strong>
          </span>
          <span>•</span>
          <span>
            Best:{' '}
            <strong className="text-emerald-400 font-mono">
              {formatCurrency(summary.best_trade, currency, true)}
            </strong>
          </span>
          <span>•</span>
          <span>
            Worst:{' '}
            <strong className="text-rose-400 font-mono">
              {formatCurrency(summary.worst_trade, currency)}
            </strong>
          </span>
          <span>•</span>
          <button
            type="button"
            onClick={() => setCapitalEventsModalOpen(true)}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161D2E] text-slate-300 hover:text-white hover:border-indigo-500/50 border border-[#1E2638] transition cursor-pointer"
          >
            <Wallet className="w-3 h-3 text-indigo-400" />
            <span>Capital Added:</span>
            <span
              className={`font-mono font-semibold ${
                capitalAdded >= 0 ? 'text-indigo-300' : 'text-rose-400'
              }`}
            >
              {capitalAdded >= 0 ? '+' : ''}
              {formatCurrency(capitalAdded, currency)}
            </span>
          </button>
        </div>

        <div>
          {hasStartingBalance && summary.current_balance !== null ? (
            <div className="flex items-center gap-3">
              <span className="text-slate-400">
                Total Account Equity:{' '}
                <strong className="text-slate-100 font-mono">
                  {formatCurrency(summary.current_balance, currency)}
                </strong>
              </span>
              <span>•</span>
              <span className="text-slate-400">
                Total Return:{' '}
                <strong
                  className={`font-mono ${
                    (summary.total_return_pct ?? 0) >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {formatPercent(summary.total_return_pct, 1, true)}
                </strong>
              </span>
              <span>•</span>
              <span className="text-slate-500 text-[11px] font-mono">
                Start: {formatCurrency(summary.initial_balance, currency)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-slate-400">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-semibold text-slate-300">Not Configured</span>
              <span className="text-slate-500">
                (Set initial balance in settings to enable return %)
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
