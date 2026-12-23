import React from 'react';
import { formatCurrency } from '../../utils/formatters';

export const pnlTone = (value: number) =>
  value > 0 ? 'text-gain' : value < 0 ? 'text-loss' : 'text-ink-2';

/** A signed rupee amount. Colour never carries the meaning alone. */
export const Pnl: React.FC<{ value: number; className?: string }> = ({ value, className = '' }) => (
  <span className={`num whitespace-nowrap ${pnlTone(value)} ${className}`}>
    {formatCurrency(value, 'INR', true)}
  </span>
);

/** Slim rounded bar growing left (loss) or right (gain) from a shared zero line. */
export const DivergingBar: React.FC<{ value: number; max: number }> = ({ value, max }) => {
  const width = max > 0 ? Math.max((Math.abs(value) / max) * 100, value === 0 ? 0 : 3) : 0;
  const loss = value < 0;
  return (
    <span className="grid h-3 w-full grid-cols-2 gap-1" aria-hidden="true">
      <span className="flex justify-end overflow-hidden rounded-l-full bg-hover">
        {loss && (
          <span className="bar-left grow-x origin-right rounded-l-full" style={{ width: `${width}%` }} />
        )}
      </span>
      <span className="overflow-hidden rounded-r-full bg-hover">
        {!loss && (
          <span
            className="bar-right grow-x block h-full origin-left rounded-r-full"
            style={{ width: `${width}%` }}
          />
        )}
      </span>
    </span>
  );
};
