import React from 'react';
import type { AnalyticsSummary } from '../../types/analytics';
import type { ResultFilterValue } from '../../types/trade';
import { usePreferencesStore } from '../../stores/usePreferencesStore';
import { NumberTicker } from '../ui/NumberTicker';
import { pnlTone } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { ResultsCard } from './ResultsCard';
import { formatCurrency, formatPercent, formatNumber } from '../../utils/formatters';

interface KPIHeaderProps {
  summary: AnalyticsSummary | null;
  currency?: string;
  hasStartingBalance?: boolean;
  isLoading?: boolean;
  onSelectResult?: (result: ResultFilterValue) => void;
}

const MANUAL_GOAL = 100;

const SIGNED_INR: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'INR',
  signDisplay: 'exceptZero',
};

const Metric: React.FC<{
  label: string;
  value: string;
  tone?: string;
  children: React.ReactNode;
}> = ({ label, value, tone = 'text-ink', children }) => (
  <div className="min-w-0 border-rule px-4 py-2.5 even:border-l lg:border-l lg:px-5 lg:first:border-l-0 max-lg:nth-[n+3]:border-t">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`num text-base font-semibold tracking-tight ${tone}`}>{value}</dd>
    </div>
    <dd className="num hidden flex-wrap gap-x-2.5 text-xs text-muted xl:flex">{children}</dd>
  </div>
);

export const KPIHeader: React.FC<KPIHeaderProps> = ({
  summary,
  currency = 'INR',
  isLoading = false,
  onSelectResult,
}) => {
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);

  if (isLoading || !summary) {
    return (
      <section aria-label="Trading performance" aria-busy="true">
        <Skeleton label="Loading your results…" className="h-80 w-full rounded-xl lg:h-48" />
      </section>
    );
  }

  const manualCount = summary.manual_trade_count;
  const showProgress = manualCount !== undefined && manualCount < MANUAL_GOAL;

  return (
    <section aria-label="Trading performance" className="grid gap-3 lg:grid-cols-[5fr_7fr]">
      <div className="flex min-w-0 flex-col justify-between gap-3 harbour rounded-xl bg-harbour px-5 py-4 text-white">
        <div className="flex flex-wrap items-end justify-between gap-x-4">
          <div>
            <h1 className="text-sm text-white/90">Net P&amp;L</h1>
            <p className="num text-[2rem] font-semibold leading-tight tracking-tight sm:text-[2.25rem]">
              {hideAmounts ? (
                formatCurrency(summary.net_pnl, currency, true)
              ) : (
                <NumberTicker value={summary.net_pnl} locale="en-IN" format={SIGNED_INR} />
              )}
            </p>
          </div>
          <div className="text-right">
            <h2 className="text-sm text-white/90">Win rate</h2>
            <p className="num text-[2rem] font-semibold leading-tight tracking-tight sm:text-[2.25rem]">
              {formatPercent(summary.win_rate, 1)}
            </p>
          </div>
        </div>
        <p className="num flex flex-wrap justify-between gap-x-4 text-sm text-white/90">
          <span>
            <strong className="font-semibold text-white">{formatNumber(summary.total_trades, 0)}</strong> closed trades
          </span>
          <span className="flex gap-x-2.5">
            <span>{summary.winning_trades} won</span>
            <span>{summary.losing_trades} lost</span>
            {summary.breakeven_trades > 0 && <span>{summary.breakeven_trades} breakeven</span>}
          </span>
        </p>
        {showProgress && (
          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
              <div
                className="grow-x h-full origin-left rounded-full bg-mark"
                style={{ width: `${manualCount}%` }}
              />
            </div>
            <p className="num mt-1.5 text-xs text-white/90">
              {manualCount} / {MANUAL_GOAL} manual trades entered
            </p>
          </div>
        )}
      </div>

      <ResultsCard summary={summary} onSelectResult={onSelectResult} />

      <dl className="grid min-w-0 grid-cols-2 card rounded-xl bg-surface lg:col-span-2 lg:grid-cols-4">
          <Metric label="Average win" value={formatCurrency(summary.avg_win, currency)} tone="text-gain">
            <span>Average loss {formatCurrency(Math.abs(summary.avg_loss), currency)}</span>
          </Metric>
          <Metric
            label="Profit factor"
            value={summary.profit_factor !== null ? formatNumber(summary.profit_factor, 2) : '—'}
          >
            <span>{formatCurrency(summary.gross_profit, currency)} won</span>
            <span>{formatCurrency(summary.gross_loss, currency)} lost</span>
          </Metric>
          <Metric
            label="Expectancy per trade"
            value={formatCurrency(summary.expectancy, currency, true)}
            tone={pnlTone(summary.expectancy)}
          >
            <span>Best {formatCurrency(summary.best_trade, currency, true)}</span>
            <span>Worst {formatCurrency(summary.worst_trade, currency, true)}</span>
          </Metric>
          <Metric
            label="Max drawdown"
            value={formatCurrency(summary.max_drawdown, currency)}
            tone={pnlTone(summary.max_drawdown)}
          >
            <span>Longest losing run: {summary.max_loss_streak}</span>
          </Metric>
      </dl>
    </section>
  );
};
