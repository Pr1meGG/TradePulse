import React, { useId, useMemo, useState } from 'react';
import type { EquityPoint } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { Pnl } from '../ui/Pnl';
import { Tabs } from '../ui/Tabs';
import { formatCompactInr, formatDay } from '../../utils/formatters';
import { downsample, niceTicks } from './downsample';

interface EquityCurveChartProps {
  data: EquityPoint[];
  currency?: string;
}

type Measure = 'total' | 'drawdown' | 'trades';
type Range = '30' | '100' | 'all';

const MEASURES: ReadonlyArray<{ id: Measure; label: string }> = [
  { id: 'total', label: 'Running total' },
  { id: 'drawdown', label: 'Drawdown' },
  { id: 'trades', label: 'Each trade' },
];
const RANGES: ReadonlyArray<{ id: Range; label: string }> = [
  { id: '30', label: 'Last 30' },
  { id: '100', label: 'Last 100' },
  { id: 'all', label: 'All' },
];
/** More bars than this would be thinner than a pixel. */
const MAX_BARS = 100;

const Reading: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div>
    <dt className="text-xs text-muted">{label}</dt>
    <dd>
      <Pnl value={value} className="text-base font-semibold" />
    </dd>
  </div>
);

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({ data }) => {
  const gradientId = useId();
  const [measure, setMeasure] = useState<Measure>('total');
  const [range, setRange] = useState<Range>('all');
  const [active, setActive] = useState<number | null>(null);

  const limit = range === 'all' ? data.length : Number(range);
  const shown = useMemo(
    () => data.slice(-(measure === 'trades' ? Math.min(limit, MAX_BARS) : limit)),
    [data, limit, measure]
  );

  const chart = useMemo(() => {
    const values = shown.map((point) =>
      measure === 'total'
        ? point.cumulative_pnl
        : measure === 'drawdown'
          ? point.drawdown
          : point.trade_pnl
    );
    let low = 0;
    let high = 0;
    for (const value of values) {
      if (value < low) low = value;
      if (value > high) high = value;
    }
    const span = high - low || 1;
    const top = high + (high > 0 ? span * 0.06 : 0);
    const bottom = low - (low < 0 ? span * 0.06 : 0);
    const y = (value: number) => ((top - value) / (top - bottom || 1)) * 100;
    const x = (index: number) =>
      measure === 'trades'
        ? ((index + 0.5) / values.length) * 100
        : values.length < 2
          ? 50
          : (index / (values.length - 1)) * 100;
    const line =
      measure === 'trades'
        ? ''
        : downsample(values)
            .map((index, i) => `${i ? 'L' : 'M'}${x(index).toFixed(3)} ${y(values[index]).toFixed(3)}`)
            .join('');
    return { values, x, y, line, ticks: niceTicks(low, high) };
  }, [shown, measure]);

  if (data.length === 0) {
    return (
      <Card className="panel">
        <CardHeader title="Equity" />
        <p className="py-16 text-center text-sm text-muted">
          The curve starts with your first closed trade.
        </p>
      </Card>
    );
  }

  const { values, x, y, line, ticks } = chart;
  const index = active !== null && active < shown.length ? active : shown.length - 1;
  const point = shown[index];
  const zero = y(0);
  const spansYears =
    shown[0].timestamp?.slice(0, 4) !== shown[shown.length - 1].timestamp?.slice(0, 4);
  const isLoss = measure === 'drawdown' || (measure === 'total' && values[values.length - 1] < 0);
  const tone = isLoss ? 'var(--loss)' : 'var(--gain)';

  const readPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1);
    setActive(
      measure === 'trades'
        ? Math.min(Math.floor(ratio * shown.length), shown.length - 1)
        : Math.round(ratio * (shown.length - 1))
    );
  };
  const readKey = (event: React.KeyboardEvent) => {
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    setActive(Math.min(Math.max(index + step, 0), shown.length - 1));
  };

  return (
    <Card className="panel">
      <CardHeader
        title="Equity"
        subtitle={
          <span className="num">
            Trade {point.index}
            {point.symbol ? `, ${point.symbol}` : ''}
            {point.timestamp ? `, ${formatDay(point.timestamp, true)}` : ''}
          </span>
        }
        action={
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Reading label="This trade" value={point.trade_pnl} />
            <Reading label="Running total" value={point.cumulative_pnl} />
            <Reading label="Below peak" value={point.drawdown} />
          </dl>
        }
      />

      <div className="flex h-64 min-h-0 gap-3 fit:h-auto fit:flex-1">
        <div className="num relative w-14 shrink-0 text-right text-xs text-muted" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(tick)}%` }}>
              {formatCompactInr(tick)}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Trade shown"
          aria-valuemin={shown[0].index}
          aria-valuemax={shown[shown.length - 1].index}
          aria-valuenow={point.index}
          aria-valuetext={`Trade ${point.index}, running total ${formatCompactInr(point.cumulative_pnl)}`}
          onKeyDown={readKey}
          onPointerMove={readPointer}
          onPointerDown={readPointer}
          onPointerLeave={() => setActive(null)}
          className="relative min-w-0 flex-1 touch-pan-y rounded-md"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className={`absolute inset-x-0 h-px ${tick === 0 ? 'bg-rule-strong' : 'bg-rule'}`}
              style={{ top: `${y(tick)}%` }}
            />
          ))}

          {measure === 'trades' ? (
            <div key={`bars-${range}`} className="absolute inset-0 flex" aria-hidden="true">
              {values.map((value, i) => {
                const height = Math.max(Math.abs(y(value) - zero), 0.8);
                return (
                  <span key={shown[i].index} className="relative min-w-0 flex-1">
                    <span
                      className={`grow-y absolute left-1/2 w-[62%] max-w-3 -translate-x-1/2 transition-opacity duration-150 ${
                        value < 0 ? 'bar-down origin-top rounded-b-full' : 'bar-up origin-bottom rounded-t-full'
                      } ${active === null || active === i ? '' : 'opacity-40'}`}
                      style={{
                        height: `${height}%`,
                        top: `${value < 0 ? zero : zero - height}%`,
                        animationDelay: `${Math.min(i * 6, 360)}ms`,
                      }}
                    />
                  </span>
                );
              })}
            </div>
          ) : (
            <>
              <svg
                key={`${measure}-${range}`}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="draw-in absolute inset-0 size-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id={gradientId}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    x2="0"
                    y1={isLoss ? 100 : 0}
                    y2={zero}
                  >
                    <stop offset="0" stopColor={tone} stopOpacity="0.6" />
                    <stop offset="1" stopColor={isLoss ? 'var(--loss-fill)' : 'var(--gain-fill)'} stopOpacity="0.22" />
                  </linearGradient>
                </defs>
                <path
                  d={`${line}L${x(shown.length - 1)} ${zero}L${x(0)} ${zero}Z`}
                  fill={`url(#${gradientId})`}
                />
                {/* A wide soft copy under the line, so it glows without a filter. */}
                <path
                  d={line}
                  fill="none"
                  stroke={tone}
                  strokeOpacity="0.22"
                  strokeWidth="9"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={line}
                  fill="none"
                  stroke={tone}
                  strokeWidth="2.75"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {active !== null && (
                <span
                  className="pointer-events-none absolute inset-y-0 w-px bg-rule-strong"
                  style={{ left: `${x(index)}%` }}
                />
              )}
              <span
                className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
                style={{ left: `${x(index)}%`, top: `${y(values[index])}%`, backgroundColor: tone }}
              />
            </>
          )}
        </div>
      </div>

      <div className="num mt-2 flex justify-between pl-[4.25rem] text-xs text-muted">
        <span>{shown[0].timestamp ? formatDay(shown[0].timestamp, spansYears) : `#${shown[0].index}`}</span>
        {shown.length > 1 && (
          <span>
            {shown[shown.length - 1].timestamp
              ? formatDay(shown[shown.length - 1].timestamp, spansYears)
              : `#${shown[shown.length - 1].index}`}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
        <Tabs label="Chart shows" options={MEASURES} value={measure} onChange={setMeasure} />
        {data.length > 30 && (
          <Tabs
            label="Trades in the chart"
            options={measure === 'trades' ? RANGES.slice(0, 2) : RANGES}
            value={measure === 'trades' && range === 'all' ? '100' : range}
            onChange={setRange}
          />
        )}
      </div>
    </Card>
  );
};
