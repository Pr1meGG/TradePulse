import { useMemo } from 'react';
import { formatCompactInr, formatDay } from '../../utils/formatters';
import { downsample, niceTicks } from '../dashboard/downsample';

interface WhatIfChartProps {
  actual: number[];
  without: number[];
  marks: number[];
  start: string;
  end: string;
}

/** Both running totals on one scale. The band between them is what the habit cost or earned. */
export function WhatIfChart({ actual, without, marks, start, end }: WhatIfChartProps) {
  const { line, other, band, ticks, x, y } = useMemo(() => {
    const all = [0, ...actual, ...without];
    let low = 0;
    let high = 0;
    for (const value of all) {
      if (value < low) low = value;
      if (value > high) high = value;
    }
    const pad = (high - low || 1) * 0.06;
    const top = high + pad;
    const span = high - low + pad * 2;
    const x = (index: number) => (actual.length < 2 ? 50 : (index / (actual.length - 1)) * 100);
    const y = (value: number) => ((top - value) / span) * 100;
    const points = (values: number[]) =>
      downsample(values).map((index) => `${x(index).toFixed(3)} ${y(values[index]).toFixed(3)}`);
    const a = points(actual);
    const b = points(without);
    return {
      line: `M${a.join('L')}`,
      other: `M${b.join('L')}`,
      band: `M${a.join('L')}L${[...b].reverse().join('L')}Z`,
      ticks: niceTicks(low, high),
      x,
      y,
    };
  }, [actual, without]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-52 min-h-0 gap-3 fit:h-auto fit:flex-1">
        <div className="num relative w-14 shrink-0 text-right text-xs text-muted" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(tick)}%` }}>
              {formatCompactInr(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" aria-hidden="true">
          {ticks.map((tick) => (
            <span
              key={tick}
              className={`absolute inset-x-0 h-px ${tick === 0 ? 'bg-rule-strong' : 'bg-rule'}`}
              style={{ top: `${y(tick)}%` }}
            />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="draw-in absolute inset-0 size-full overflow-visible"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d={band} fill="var(--accent)" fillOpacity="0.28" />
            <path d={line} stroke="var(--slate)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
            <path d={other} stroke="var(--link)" strokeWidth="2.75" vectorEffect="non-scaling-stroke" />
          </svg>
          {marks.length <= 60 &&
            marks.map((index) => (
              <span
                key={index}
                className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warn ring-2 ring-surface"
                style={{ left: `${x(index)}%`, top: `${y(actual[index])}%` }}
              />
            ))}
        </div>
      </div>
      <div className="num mt-2 flex justify-between pl-[4.25rem] text-xs text-muted">
        <span>{formatDay(start, true)}</span>
        <span>{formatDay(end, true)}</span>
      </div>
    </div>
  );
}
