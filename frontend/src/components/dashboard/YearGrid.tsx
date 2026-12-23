import type { EquityPoint } from '../../types/analytics';
import { formatCompactInr, formatCurrency } from '../../utils/formatters';

export interface DayTotal {
  net: number;
  trades: number;
}

/** Net result per calendar day (YYYY-MM-DD) as experienced in `timeZone`. */
export function dailyTotals(points: EquityPoint[], timeZone: string): Map<string, DayTotal> {
  // en-CA writes dates as YYYY-MM-DD.
  const dayOf = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const days = new Map<string, DayTotal>();
  for (const { timestamp, trade_pnl } of points) {
    const at = new Date(timestamp);
    if (isNaN(at.getTime())) continue;
    const date = dayOf.format(at);
    const day = days.get(date);
    days.set(date, { net: (day?.net ?? 0) + trade_pnl, trades: (day?.trades ?? 0) + 1 });
  }
  return days;
}

interface YearGridProps {
  year: number;
  days: Map<string, DayTotal>;
  onSelectDay?: (date: string) => void;
  onSelectMonth: (month: number) => void;
}

const toneOf = (net: number) => (net < 0 ? 'loss' : 'gain');
const plural = (count: number) => `${count} ${count === 1 ? 'trade' : 'trades'}`;

/**
 * A year at a glance: one square a day, one column a week, then the months.
 * After Kibo UI's Contribution Graph, with gain and loss colours instead of one scale.
 */
export function YearGrid({ year, days, onSelectDay, onSelectMonth }: YearGridProps) {
  const leading = (new Date(year, 0, 1).getDay() + 6) % 7;
  const cells: Array<{ date: string; month: number; total?: DayTotal }> = [];
  const months = Array.from({ length: 12 }, () => ({ net: 0, trades: 0 }));
  let max = 1;
  for (let at = new Date(year, 0, 1); at.getFullYear() === year; at.setDate(at.getDate() + 1)) {
    const month = at.getMonth();
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    const total = days.get(date);
    if (total) {
      max = Math.max(max, Math.abs(total.net));
      months[month].net += total.net;
      months[month].trades += total.trades;
    }
    cells.push({ date, month, total });
  }

  return (
    <div className="panel-body space-y-6">
      <div className="overflow-x-auto p-0.5 [scrollbar-width:thin]">
        <div className="grid min-w-[44rem] grid-flow-col grid-cols-[repeat(54,minmax(0,1fr))] grid-rows-[repeat(7,auto)] gap-[3px]">
          {cells.map(({ date, month, total }, index) => {
            const style = index === 0 ? { gridRowStart: leading + 1 } : undefined;
            if (!total) {
              return (
                <span
                  key={date}
                  style={style}
                  className={`aspect-square rounded-[3px] ${month % 2 ? 'bg-sunken' : 'bg-hover/60'}`}
                />
              );
            }
            const strength = Math.round((Math.abs(total.net) / max) * 100);
            const label = `${date}: ${plural(total.trades)}, net ${formatCurrency(total.net, 'INR', true)}`;
            return (
              <button
                key={date}
                type="button"
                title={label}
                aria-label={`${label}. Show in ledger`}
                onClick={() => onSelectDay?.(date)}
                className="aspect-square rounded-[3px] outline-offset-1 hover:outline-2 hover:outline-mark"
                style={{
                  ...style,
                  backgroundColor: 
                    total.net === 0
                      ? 'var(--slate)'
                      : `color-mix(in oklab, var(--${toneOf(total.net)}) ${strength}%, var(--${toneOf(total.net)}-fill))`,
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {months.map(({ net, trades }, month) => {
          const name = new Date(year, month, 1).toLocaleDateString('en-IN', { month: 'long' });
          return (
            <button
              key={name}
              type="button"
              disabled={trades === 0}
              onClick={() => onSelectMonth(month + 1)}
              className="num rounded-lg bg-sunken px-3 py-2.5 text-left transition-colors enabled:hover:bg-hover"
            >
              <span className="block text-xs text-muted">{name}</span>
              <span
                className={`block text-base font-semibold ${
                  trades === 0 ? 'text-muted' : net < 0 ? 'text-loss' : 'text-gain'
                }`}
              >
                {trades === 0 ? '—' : `${net > 0 ? '+' : ''}${formatCompactInr(Math.round(net))}`}
              </span>
              <span className="block text-xs text-muted">{trades === 0 ? 'No trades' : plural(trades)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
