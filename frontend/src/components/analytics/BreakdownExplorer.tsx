import { useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { BreakdownItem } from '../../types/analytics';
import { formatCompactInr, formatCurrency, formatNumber, formatPercent } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { DivergingBar, Pnl, pnlTone } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { Tabs } from '../ui/Tabs';
import { BreakdownTable } from './BreakdownTable';
import { BreakEvenNote, breakEvenRate, WinRing, WonLostBars } from './WinRing';

const VIEWS = [
  { id: 'net_pnl', label: 'Net P&L' },
  { id: 'avg_trade', label: 'Average' },
  { id: 'win_rate', label: 'Win rate' },
  { id: 'total_trades', label: 'Trades' },
  { id: 'table', label: 'Table' },
] as const;

type ViewId = (typeof VIEWS)[number]['id'];
type Measure = Exclude<ViewId, 'table'>;

const SMALL_SAMPLE = 20;

const isMoney = (measure: Measure) => measure === 'net_pnl' || measure === 'avg_trade';
const plural = (count: number) => `${count} ${count === 1 ? 'trade' : 'trades'}`;

const show = (item: BreakdownItem, measure: Measure) =>
  isMoney(measure)
    ? formatCurrency(item[measure], 'INR', true)
    : measure === 'win_rate'
      ? formatPercent(item.win_rate, 1)
      : formatNumber(item.total_trades, 0);

const showShort = (item: BreakdownItem, measure: Measure) =>
  isMoney(measure)
    ? `${item[measure] > 0 ? '+' : ''}${formatCompactInr(Math.round(item[measure]))}`
    : show(item, measure);

interface BreakdownExplorerProps {
  title: string;
  segmentLabel: string;
  items: BreakdownItem[];
  isLoading: boolean;
  emptyText?: string;
  action?: ReactNode;
  /** Columns keep the order given, for things that have one, such as weekdays. */
  layout?: 'ranked' | 'columns';
  /** Opens the trades behind an item. Return undefined when the ledger cannot filter by it. */
  openTrades?: (item: BreakdownItem) => (() => void) | undefined;
}

/** Compare a group on the left, read one of it on the right. */
export function BreakdownExplorer({
  title,
  segmentLabel,
  items,
  isLoading,
  emptyText = 'Nothing to compare yet.',
  action,
  layout = 'ranked',
  openTrades,
}: BreakdownExplorerProps) {
  const [view, setView] = useState<ViewId>('net_pnl');
  const [picked, setPicked] = useState<string | null>(null);

  if (isLoading || items.length === 0) {
    return (
      <Card className="panel" aria-busy={isLoading}>
        <CardHeader title={title} action={action} />
        {isLoading ? (
          <Skeleton className="h-72 w-full fit:h-auto fit:flex-1" />
        ) : (
          <p className="m-auto py-10 text-center text-sm text-muted">{emptyText}</p>
        )}
      </Card>
    );
  }

  const measure: Measure = view === 'table' ? 'net_pnl' : view;
  const ranked = [...items].sort((a, b) => b[measure] - a[measure]);
  const rows = layout === 'columns' ? items : ranked;
  const chosen = items.find((item) => item.key === picked) ?? ranked[0];
  const max = Math.max(...items.map((item) => Math.abs(item[measure])));

  return (
    <Card className="panel">
      <CardHeader
        title={title}
        action={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {action}
            <Tabs label="Compare by" options={VIEWS} value={view} onChange={setView} />
          </div>
        }
      />
      {view === 'table' ? (
        <BreakdownTable items={ranked} segmentLabel={segmentLabel} />
      ) : (
        <div className="grid min-w-0 gap-5 fit:min-h-0 fit:flex-1 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-7 fit:grid-rows-[minmax(0,1fr)]">
          {layout === 'columns' ? (
            <Columns rows={rows} measure={measure} chosen={chosen} onPick={setPicked} />
          ) : (
            <ul className="panel-body flex flex-col gap-1" aria-label={title}>
              {rows.map((item) => {
                const isChosen = item.key === chosen.key;
                return (
                  <li key={item.key} className="fit:max-h-32 fit:min-h-14 fit:flex-1">
                    <button
                      type="button"
                      aria-pressed={isChosen}
                      onClick={() => setPicked(item.key)}
                      className={`grid h-full min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1.5 rounded-lg px-3 py-2 text-left outline-offset-[-2px] transition-colors sm:grid-cols-[9rem_minmax(0,1fr)_7.5rem] ${
                        isChosen ? 'bg-accent-soft' : 'hover:bg-hover/60'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink" title={item.label}>
                          {item.label}
                        </span>
                        <span className="num block text-xs text-muted">{plural(item.total_trades)}</span>
                      </span>
                      <span className="max-sm:col-span-2 max-sm:row-start-2">
                        {isMoney(measure) ? (
                          <DivergingBar value={item[measure]} max={max} />
                        ) : (
                          <span className="block h-3 overflow-hidden rounded-full bg-hover" aria-hidden="true">
                            <span
                              className="block h-full rounded-full bg-linear-to-r from-accent to-link transition-[width] duration-500 ease-out"
                              style={{ width: `${(item[measure] / (measure === 'win_rate' ? 100 : max)) * 100}%` }}
                            />
                          </span>
                        )}
                      </span>
                      <span
                        className={`num text-right text-base font-semibold ${
                          isMoney(measure) ? pnlTone(item[measure]) : 'text-ink'
                        }`}
                      >
                        {show(item, measure)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <Detail item={chosen} onOpenTrades={openTrades?.(chosen)} />
        </div>
      )}
    </Card>
  );
}

interface ColumnsProps {
  rows: BreakdownItem[];
  measure: Measure;
  chosen: BreakdownItem;
  onPick: (key: string) => void;
}

/** Upright bars around a shared zero line. */
function Columns({ rows, measure, chosen, onPick }: ColumnsProps) {
  const values = rows.map((item) => item[measure]);
  const high = Math.max(...values, 0);
  const low = Math.min(...values, 0);
  const span = high - low || 1;
  const zero = (high / span) * 100;

  return (
    <div className="flex h-72 min-w-0 gap-1.5 fit:h-auto fit:min-h-0">
      {rows.map((item, index) => {
        const value = item[measure];
        const isLoss = value < 0;
        const isChosen = item.key === chosen.key;
        const height = (Math.abs(value) / span) * 100;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={isChosen}
            aria-label={`${item.label}: ${show(item, measure)}, ${plural(item.total_trades)}`}
            onClick={() => onPick(item.key)}
            className={`flex min-w-0 flex-1 flex-col rounded-lg px-1 pb-2.5 pt-3 outline-offset-[-2px] transition-colors ${
              isChosen ? 'bg-accent-soft' : 'bg-sunken hover:bg-hover/60'
            }`}
          >
            {/* Room at both ends for the figure that sits on the bar. */}
            <span className="relative my-6 block min-h-0 flex-1">
              <span className="absolute inset-x-0 h-px bg-rule-strong" style={{ top: `${zero}%` }} />
              <span
                className={`grow-y absolute left-1/2 w-3/5 max-w-16 -translate-x-1/2 ${
                  isLoss
                    ? 'bar-down origin-top rounded-b-lg'
                    : `${isMoney(measure) ? 'bar-up' : 'bg-linear-to-t from-accent to-link'} origin-bottom rounded-t-lg`
                }`}
                style={{
                  top: `${isLoss ? zero : zero - height}%`,
                  height: `${height}%`,
                  animationDelay: `${index * 40}ms`,
                }}
              />
              <span
                className={`num absolute inset-x-0 text-center text-xs font-semibold sm:text-sm ${
                  isMoney(measure) ? pnlTone(value) : 'text-ink'
                } ${isLoss ? 'pt-1' : '-translate-y-full pb-1'}`}
                style={{ top: `${isLoss ? zero + height : zero - height}%` }}
              >
                {showShort(item, measure)}
              </span>
            </span>
            <span className="truncate text-sm font-semibold text-ink">
              <span className="sm:hidden">{item.label.slice(0, 3)}</span>
              <span className="max-sm:hidden">{item.label}</span>
            </span>
            <span className="num text-xs text-muted">
              {item.total_trades}
              <span className="max-sm:hidden"> {item.total_trades === 1 ? 'trade' : 'trades'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Detail({ item, onOpenTrades }: { item: BreakdownItem; onOpenTrades?: () => void }) {
  const breakEven = breakEvenRate(
    item.winning_trades ? item.gross_profit / item.winning_trades : 0,
    item.losing_trades ? item.gross_loss / item.losing_trades : 0
  );
  return (
    <section
      aria-label={`${item.label} in detail`}
      aria-live="polite"
      className="panel-body flex flex-col gap-4 rounded-xl bg-sunken p-4 sm:p-5"
    >
      <div>
        <h3 className="truncate text-sm font-semibold text-ink-2">{item.label}</h3>
        <Pnl value={item.net_pnl} className="text-[1.75rem] font-semibold leading-tight tracking-tight" />
      </div>
      <div className="flex items-center gap-5">
        <WinRing winRate={item.win_rate} breakEven={breakEven} className="size-28" />
        <dl className="min-w-0 flex-1 space-y-1.5 text-sm">
          {[
            ['Won', String(item.winning_trades)],
            ['Lost', String(item.losing_trades)],
            ['Profit factor', item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-muted">{label}</dt>
              <dd className="num font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <BreakEvenNote winRate={item.win_rate} breakEven={breakEven} />
      <WonLostBars won={item.gross_profit} lost={item.gross_loss} format={(value) => formatCurrency(value)} />
      {item.total_trades < SMALL_SAMPLE && (
        <p className="num text-sm text-warn">
          Only {plural(item.total_trades)}. Read it as a hint until there are {SMALL_SAMPLE}.
        </p>
      )}
      {onOpenTrades && (
        <Button variant="outline" onClick={onOpenTrades} className="mt-auto w-full">
          See {item.total_trades === 1 ? 'this trade' : `these ${item.total_trades} trades`}
          <ArrowRight className="ml-1 size-4" aria-hidden="true" />
        </Button>
      )}
    </section>
  );
}
