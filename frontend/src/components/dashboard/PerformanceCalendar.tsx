import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { accountsApi } from '../../api/accountsApi';
import { analyticsApi } from '../../api/analyticsApi';
import { keepBook, useScope } from '../filters/useScope';
import type { CalendarDayStats } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { Pnl } from '../ui/Pnl';
import { Tabs } from '../ui/Tabs';
import { dailyTotals, YearGrid } from './YearGrid';
import { formatCompactInr, formatCurrency } from '../../utils/formatters';

interface PerformanceCalendarProps {
  accountId: string;
  currency?: string;
  onSelectDay?: (date: string) => void;
}

interface MonthRef {
  year: number;
  month: number; // 1 to 12
}

const SPANS = [
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
] as const;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const monthOf = (date: Date): MonthRef => ({ year: date.getFullYear(), month: date.getMonth() + 1 });

const shiftMonth = ({ year, month }: MonthRef, by: number): MonthRef =>
  monthOf(new Date(year, month - 1 + by, 1));

const signedCompact = (value: number) => `${value > 0 ? '+' : ''}${formatCompactInr(Math.round(value))}`;

export const PerformanceCalendar: React.FC<PerformanceCalendarProps> = ({
  accountId,
  onSelectDay,
}) => {
  const [span, setSpan] = useState<'month' | 'year'>('month');
  const isYear = span === 'year';
  const [picked, setPicked] = useState<MonthRef | null>(null);

  const scope = useScope(accountId);
  // Shares the dashboard's equity query, to open on the month last traded.
  const { data: equity, isPending: isEquityPending } = useQuery({
    queryKey: ['analytics', 'equity-curve', accountId, ...scope.key],
    queryFn: () => analyticsApi.getEquityCurve(accountId, scope.params),
    placeholderData: keepBook(accountId),
    enabled: !!accountId,
  });
  const lastTraded = equity?.[equity.length - 1]?.timestamp;
  const { year, month } = picked ?? monthOf(lastTraded ? new Date(lastTraded) : new Date());

  const { data: days = [] } = useQuery({
    queryKey: ['analytics', 'calendar', accountId, year, month, ...scope.key],
    queryFn: () => analyticsApi.getCalendar(accountId, year, month, scope.params),
    enabled: !!accountId && !isEquityPending && !isYear,
  });

  // The year is added up here from the equity points, in the book's timezone like the month.
  const { data: account } = useQuery({
    queryKey: ['account', accountId],
    queryFn: () => accountsApi.getAccount(accountId),
    enabled: !!accountId && isYear,
  });
  const timezone = account?.source_timezone;
  const yearDays = useMemo(
    () => (isYear && equity && timezone ? dailyTotals(equity, timezone) : null),
    [isYear, equity, timezone]
  );
  const inView = isYear
    ? [...(yearDays ?? [])]
        .filter(([date]) => date.startsWith(`${year}-`))
        .map(([, day]) => ({ net_pnl: day.net, total_trades: day.trades }))
    : days;

  const byDate = new Map<string, CalendarDayStats>(days.map((day) => [day.date, day]));
  const maxDay = Math.max(...days.map((day) => Math.abs(day.net_pnl)), 1);
  const total = inView.reduce((sum, day) => sum + day.net_pnl, 0);
  const tradeCount = inView.reduce((sum, day) => sum + day.total_trades, 0);
  const greenDays = inView.filter((day) => day.net_pnl > 0).length;
  const redDays = inView.filter((day) => day.net_pnl < 0).length;

  const leading = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [
    ...Array<null>(leading).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => cells[week * 7 + day] ?? null)
  );
  const dateKey = (day: number) =>
    `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return (
    <Card className="panel">
      <CardHeader
        title="Calendar"
        subtitle={
          <span className="num">
            <Pnl value={total} className="font-semibold" /> from {tradeCount}{' '}
            {tradeCount === 1 ? 'trade' : 'trades'}, {greenDays} up and {redDays} down{' '}
            {redDays === 1 ? 'day' : 'days'}
          </span>
        }
        action={
          <div className="flex flex-wrap items-center gap-1">
            <Tabs label="Calendar span" options={SPANS} value={span} onChange={setSpan} />
            <Button
              variant="ghost"
              size="sm"
              className="w-9 px-0"
              onClick={() => setPicked(shiftMonth({ year, month }, isYear ? -12 : -1))}
              aria-label={isYear ? 'Previous year' : 'Previous month'}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-32 text-center text-sm font-semibold text-ink" aria-live="polite">
              {isYear
                ? year
                : new Date(year, month - 1, 1).toLocaleDateString('en-IN', {
                    month: 'long',
                    year: 'numeric',
                  })}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="w-9 px-0"
              onClick={() => setPicked(shiftMonth({ year, month }, isYear ? 12 : 1))}
              aria-label={isYear ? 'Next year' : 'Next month'}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        }
      />

      {isYear ? (
        yearDays && (
          <YearGrid
            year={year}
            days={yearDays}
            onSelectDay={onSelectDay}
            onSelectMonth={(next) => {
              setPicked({ year, month: next });
              setSpan('month');
            }}
          />
        )
      ) : (
      <div
        className="panel-body grid auto-rows-[3.25rem] grid-cols-7 grid-rows-[auto] gap-1.5 fit:auto-rows-[minmax(2.75rem,1fr)] sm:auto-rows-[4rem] sm:grid-cols-[repeat(7,minmax(0,1fr))_minmax(4.5rem,0.9fr)]"
      >
        {WEEKDAYS.map((day) => (
          <div key={day} className="pb-1 text-xs text-muted sm:pl-2">
            {day}
          </div>
        ))}
        <div className="hidden pb-1 text-right text-xs text-muted sm:block">Week</div>

        {weeks.map((week, weekIndex) => {
          const weekStats = week.map((day) => (day ? byDate.get(dateKey(day)) : undefined));
          const weekTotal = weekStats.reduce((sum, day) => sum + (day?.net_pnl ?? 0), 0);
          const weekTraded = weekStats.some((day) => day && day.total_trades > 0);
          return (
            <React.Fragment key={weekIndex}>
              {week.map((day, dayIndex) => {
                if (!day) return <div key={dayIndex} />;
                const date = dateKey(day);
                const stats = byDate.get(date);
                if (!stats || stats.total_trades === 0) {
                  return (
                    <div
                      key={dayIndex}
                      className="num rounded-lg bg-sunken p-1.5 text-xs text-muted sm:p-2"
                    >
                      {day}
                    </div>
                  );
                }
                const fill =
                  stats.net_pnl > 0 ? '--gain-fill' : stats.net_pnl < 0 ? '--loss-fill' : '--pill';
                const strength = 50 + Math.round((Math.abs(stats.net_pnl) / maxDay) * 50);
                const label = `${date}: ${stats.total_trades} ${
                  stats.total_trades === 1 ? 'trade' : 'trades'
                }, net ${formatCurrency(stats.net_pnl, 'INR', true)}`;
                return (
                  <button
                    key={dayIndex}
                    type="button"
                    onClick={() => onSelectDay?.(date)}
                    title={label}
                    aria-label={`${label}. Show in ledger`}
                    className="num flex min-w-0 flex-col justify-between rounded-lg p-1.5 text-left text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.16)] outline-offset-[-2px] transition-[filter] duration-150 hover:outline-2 hover:outline-mark sm:p-2"
                    style={{
                      backgroundColor: `color-mix(in srgb, var(${fill}) ${strength}%, var(--surface))`,
                    }}
                  >
                    <span className="flex w-full justify-between text-xs">
                      <span>{day}</span>
                      {stats.total_trades > 1 && (
                        <span className="hidden sm:inline">{stats.total_trades}×</span>
                      )}
                    </span>
                    <span className="w-full truncate text-[0.6875rem] font-semibold min-[400px]:text-xs sm:text-sm">
                      {signedCompact(stats.net_pnl)}
                    </span>
                  </button>
                );
              })}
              <div className="hidden items-end justify-end pb-2 text-sm sm:flex">
                {weekTraded && (
                  <span
                    className={`num font-semibold ${weekTotal < 0 ? 'text-loss' : 'text-gain'}`}
                  >
                    {signedCompact(weekTotal)}
                  </span>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
      )}
    </Card>
  );
};
