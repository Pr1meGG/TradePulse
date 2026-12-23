import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { BreakdownItem } from '../../types/analytics';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { Pnl } from '../ui/Pnl';
import { BreakEvenNote, breakEvenRate, WinRing } from './WinRing';

interface FaceOffProps {
  long: BreakdownItem;
  short: BreakdownItem;
  onOpenTrades?: (side: 'BUY' | 'SELL') => void;
}

const ROWS: Array<{
  label: string;
  value: (item: BreakdownItem) => number | null;
  show: (value: number) => string;
}> = [
  { label: 'Trades', value: (item) => item.total_trades, show: (value) => formatNumber(value, 0) },
  { label: 'Average trade', value: (item) => item.avg_trade, show: (value) => formatCurrency(value, 'INR', true) },
  { label: 'Profit factor', value: (item) => item.profit_factor, show: (value) => formatNumber(value, 2) },
  { label: 'Money won', value: (item) => item.gross_profit, show: (value) => formatCurrency(value) },
  { label: 'Money lost', value: (item) => item.gross_loss, show: (value) => formatCurrency(value) },
];

/** Long and short side by side, meeting in the middle. */
export function FaceOff({ long, short, onOpenTrades }: FaceOffProps) {
  const sides = [
    { item: long, side: 'BUY', name: 'Long', icon: ArrowUpRight },
    { item: short, side: 'SELL', name: 'Short', icon: ArrowDownRight },
  ] as const;

  return (
    <Card className="panel">
      <CardHeader title="Long against short" />
      <div className="panel-body flex flex-col gap-6">
        <div className="grid gap-4 md:grid-cols-2">
          {sides.map(({ item, side, name, icon: Icon }) => {
            const breakEven = breakEvenRate(
              item.winning_trades ? item.gross_profit / item.winning_trades : 0,
              item.losing_trades ? item.gross_loss / item.losing_trades : 0
            );
            return (
              <section
                key={side}
                aria-label={name}
                className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl bg-sunken p-5"
              >
                <WinRing winRate={item.win_rate} breakEven={breakEven} className="size-32" />
                <div className="min-w-44 flex-1 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-base font-semibold text-ink">
                    <Icon className="size-5 text-link" aria-hidden="true" />
                    {name}
                  </h3>
                  <Pnl
                    value={item.net_pnl}
                    className="block text-[1.75rem] font-semibold leading-tight tracking-tight"
                  />
                  <BreakEvenNote winRate={item.win_rate} breakEven={breakEven} />
                  {onOpenTrades && (
                    <Button variant="outline" size="sm" onClick={() => onOpenTrades(side)}>
                      See {name.toLowerCase()} trades
                    </Button>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <dl className="flex flex-1 flex-col justify-evenly gap-4 px-1">
          {ROWS.map(({ label, value, show }) => {
            const pair = [value(long), value(short)];
            const max = Math.max(...pair.map((entry) => Math.abs(entry ?? 0)), Number.EPSILON);
            return (
              <div key={label} className="grid grid-cols-2 gap-x-1 gap-y-1.5">
                <dt className="col-span-2 row-start-1 text-center text-sm text-muted">{label}</dt>
                {pair.map((entry, index) => (
                  <dd key={index} className={`row-start-2 ${index === 0 ? 'text-left' : 'text-right'}`}>
                    <span className="num -mt-7 block text-base font-semibold text-ink">
                      {entry === null ? '—' : show(entry)}
                    </span>
                    <span
                      className={`mt-1 flex h-2.5 overflow-hidden bg-hover ${
                        index === 0 ? 'justify-end rounded-l-full' : 'rounded-r-full'
                      }`}
                      aria-hidden="true"
                    >
                      <span
                        className={`grow-x ${
                          index === 0 ? 'origin-right rounded-l-full' : 'origin-left rounded-r-full'
                        } ${
                          (entry ?? 0) < 0
                            ? 'bg-loss'
                            : index === 0
                              ? 'bg-linear-to-l from-accent to-link'
                              : 'bg-linear-to-r from-[#1f7fb5] to-mark'
                        }`}
                        style={{ width: `${(Math.abs(entry ?? 0) / max) * 100}%` }}
                      />
                    </span>
                  </dd>
                ))}
              </div>
            );
          })}
        </dl>
      </div>
    </Card>
  );
}
