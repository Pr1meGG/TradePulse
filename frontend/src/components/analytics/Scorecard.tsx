import type { ReactNode } from 'react';
import type { KPIHUDMetrics } from '../../types/analytics';
import { formatCurrency, formatDuration, formatNumber, formatPercent } from '../../utils/formatters';
import { Card, CardHeader } from '../ui/Card';
import { pnlTone } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { BreakEvenNote, breakEvenRate, WinRing, WonLostBars } from './WinRing';

interface ScorecardProps {
  summary: KPIHUDMetrics | null;
  currency?: string;
  isLoading?: boolean;
  /** Results of the latest trades, oldest first. */
  recent?: number[];
}

const describeStreak = (streak: number) => {
  if (streak === 0) return 'None';
  const count = Math.abs(streak);
  const noun = streak > 0 ? (count === 1 ? 'win' : 'wins') : count === 1 ? 'loss' : 'losses';
  return `${count} ${noun}`;
};

const Block = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`flex min-w-0 flex-col gap-3 rounded-xl bg-sunken p-4 ${className}`}>
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    {children}
  </section>
);

const Figure = ({ label, value, tone = 'text-ink' }: { label: string; value: string; tone?: string }) => (
  <div>
    <dt className="text-sm text-muted">{label}</dt>
    <dd className={`num text-lg font-semibold leading-snug tracking-tight ${tone}`}>{value}</dd>
  </div>
);

export function Scorecard({ summary, currency = 'INR', isLoading = false, recent = [] }: ScorecardProps) {
  if (isLoading || !summary || summary.total_trades === 0) {
    return (
      <Card className="panel" aria-busy={isLoading}>
        <CardHeader title="Scorecard" />
        {isLoading ? (
          <Skeleton className="h-72 w-full fit:h-auto fit:flex-1" />
        ) : (
          <p className="m-auto py-10 text-center text-sm text-muted">Log a closed trade to see your numbers.</p>
        )}
      </Card>
    );
  }

  const ratio = (value: number | null) => (value !== null ? formatNumber(value, 2) : '—');
  const breakEven = breakEvenRate(summary.avg_win, summary.avg_loss);
  const biggest = Math.max(...recent.map(Math.abs), 1);

  return (
    <Card className="panel">
      <CardHeader title="Scorecard" />
      <div className="panel-body grid gap-3 md:grid-cols-2 lg:grid-cols-3 fit:grid-rows-[minmax(min-content,3fr)_minmax(min-content,2fr)]">
        <Block title="Is there an edge?">
          <div className="flex flex-1 items-center gap-6">
            <WinRing winRate={summary.win_rate} breakEven={breakEven} className="size-32" />
            <dl className="space-y-3">
              <Figure label="Closed trades" value={formatNumber(summary.total_trades, 0)} />
              <Figure
                label="Expectancy per trade"
                value={formatCurrency(summary.expectancy, currency, true)}
                tone={pnlTone(summary.expectancy)}
              />
            </dl>
          </div>
          <BreakEvenNote winRate={summary.win_rate} breakEven={breakEven} />
        </Block>

        <Block title="Money won and lost">
          <div>
            <p className={`num text-[2rem] font-semibold leading-none tracking-tight ${pnlTone(summary.net_pnl)}`}>
              {formatCurrency(summary.net_pnl, currency, true)}
            </p>
            <p className="mt-1.5 text-sm text-muted">Net P&amp;L</p>
          </div>
          <WonLostBars
            won={summary.gross_profit}
            lost={summary.gross_loss}
            format={(value) => formatCurrency(value, currency)}
          />
          <p className="num mt-auto text-sm text-ink-2">
            Profit factor <strong className="font-semibold text-ink">{ratio(summary.profit_factor)}</strong>
          </p>
        </Block>

        <Block title="A typical win and loss" className="md:max-lg:col-span-2">
          <WonLostBars
            won={summary.avg_win}
            lost={summary.avg_loss}
            format={(value) => formatCurrency(value, currency)}
          />
          <p className="num text-sm text-ink-2">
            An average win is{' '}
            <strong className="font-semibold text-ink">{ratio(summary.win_loss_ratio)}×</strong> an average loss.
          </p>
          <dl className="mt-auto grid grid-cols-2 gap-4">
            <Figure
              label="Best trade"
              value={formatCurrency(summary.best_trade, currency, true)}
              tone={pnlTone(summary.best_trade)}
            />
            <Figure
              label="Worst trade"
              value={formatCurrency(summary.worst_trade, currency, true)}
              tone={pnlTone(summary.worst_trade)}
            />
          </dl>
        </Block>

        <Block
          title={recent.length > 0 ? `Last ${recent.length} trades` : 'Streaks'}
          className="md:col-span-2"
        >
          {recent.length > 0 && (
            <div
              role="img"
              aria-label={`${recent.filter((value) => value > 0).length} won and ${recent.filter((value) => value < 0).length} lost`}
              className="flex min-h-16 flex-1 gap-[3px]"
            >
              {recent.map((value, index) => (
                <span key={index} className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-1 items-end">
                    {value > 0 && (
                      <span
                        className="bar-up w-full rounded-t-[3px]"
                        style={{ height: `${Math.max((value / biggest) * 100, 6)}%` }}
                      />
                    )}
                  </span>
                  <span className="h-px bg-rule-strong" />
                  <span className="flex-1">
                    {value < 0 && (
                      <span
                        className="bar-down block w-full rounded-b-[3px]"
                        style={{ height: `${Math.max((-value / biggest) * 100, 6)}%` }}
                      />
                    )}
                  </span>
                </span>
              ))}
            </div>
          )}
          <dl className="grid grid-cols-3 gap-4">
            <Figure label="Current run" value={describeStreak(summary.current_streak)} />
            <Figure label="Longest winning run" value={describeStreak(summary.max_win_streak)} />
            <Figure label="Longest losing run" value={describeStreak(-summary.max_loss_streak)} />
          </dl>
        </Block>

        <Block title="Deepest fall from a peak" className="md:max-lg:col-span-2">
          <p className={`num text-[2rem] font-semibold leading-none tracking-tight ${pnlTone(summary.max_drawdown)}`}>
            {formatCurrency(summary.max_drawdown, currency)}
          </p>
          <p className="num text-sm text-ink-2">
            {summary.max_drawdown < 0 && summary.avg_win > 0
              ? `It takes about ${Math.ceil(-summary.max_drawdown / summary.avg_win)} average wins to earn that back.`
              : 'No fall yet.'}
          </p>
          {summary.avg_duration_seconds > 0 && (
            <dl className="mt-auto">
              <Figure
                label="Average holding time"
                value={formatDuration(Math.round(summary.avg_duration_seconds))}
              />
            </dl>
          )}
          <p className="num sr-only">Loss rate {formatPercent(summary.loss_rate, 1)}</p>
        </Block>
      </div>
    </Card>
  );
}
