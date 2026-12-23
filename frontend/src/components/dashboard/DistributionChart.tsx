import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import { keepBook, useScope } from '../filters/useScope';
import { Card, CardHeader } from '../ui/Card';
import { Skeleton } from '../ui/Skeleton';
import { Tabs } from '../ui/Tabs';
import { formatCompactInr, formatCurrency } from '../../utils/formatters';

interface DistributionChartProps {
  accountId: string;
  averageWin?: number;
  averageLoss?: number;
}

const DETAIL = { rough: 8, normal: 16, fine: 28 };
const DETAIL_OPTIONS = [
  { id: 'rough', label: 'Rough' },
  { id: 'normal', label: 'Normal' },
  { id: 'fine', label: 'Fine' },
] as const;

export const DistributionChart: React.FC<DistributionChartProps> = ({
  accountId,
  averageWin = 0,
  averageLoss = 0,
}) => {
  const [detail, setDetail] = useState<keyof typeof DETAIL>('normal');
  const [active, setActive] = useState<number | null>(null);
  const scope = useScope(accountId);
  const { data: bins = [], isLoading } = useQuery({
    queryKey: ['analytics', 'distribution', accountId, DETAIL[detail], ...scope.key],
    queryFn: () => analyticsApi.getDistribution(accountId, DETAIL[detail], scope.params),
    placeholderData: keepBook(accountId),
    enabled: !!accountId,
  });

  const max = Math.max(...bins.map((bin) => bin.count), 1);
  const busiest = bins.findIndex((bin) => bin.count === max);
  const shown = bins[active ?? busiest];
  const low = bins[0]?.bin_min ?? 0;
  const range = (bins[bins.length - 1]?.bin_max ?? 0) - low || 1;
  const markers = [
    { label: 'Average loss', value: -Math.abs(averageLoss), tone: 'text-loss' },
    { label: 'Average win', value: averageWin, tone: 'text-gain' },
  ].filter(({ value }) => value !== 0 && value >= low && value <= low + range);
  const labelEvery = Math.ceil(bins.length / 8);

  return (
    <Card className="panel">
      <CardHeader
        title="Size of wins and losses"
        subtitle={
          shown ? (
            <span className="num" aria-live="polite">
              {active === null ? 'Most often: ' : ''}
              <strong className="font-semibold text-ink">
                {shown.count} {shown.count === 1 ? 'trade' : 'trades'}
              </strong>{' '}
              between {formatCurrency(shown.bin_min, 'INR', true)} and{' '}
              {formatCurrency(shown.bin_max, 'INR', true)}
            </span>
          ) : undefined
        }
        action={<Tabs label="Chart detail" options={DETAIL_OPTIONS} value={detail} onChange={setDetail} />}
      />
      {isLoading ? (
        <Skeleton className="h-64 w-full fit:h-auto fit:flex-1" />
      ) : bins.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">No closed trades to group yet.</p>
      ) : (
        <div className="relative flex h-72 min-h-0 flex-col pt-12 fit:h-auto fit:flex-1">
        {/* Where a typical loss and a typical win fall. */}
        {markers.map(({ label, value, tone }) => (
          <div
            key={label}
            className="pointer-events-none absolute inset-y-0 z-10 border-l-2 border-dashed border-mark/70"
            style={{ left: `${((value - low) / range) * 100}%` }}
          >
            <p className="absolute left-0 top-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-surface px-2 text-center text-xs text-muted">
              {label}
              <span className={`num block text-sm font-semibold ${tone}`}>
                {formatCurrency(value, 'INR', true)}
              </span>
            </p>
          </div>
        ))}
        <ul
          className="flex min-h-0 flex-1 border-b border-rule-strong"
          tabIndex={0}
          aria-label="Trades by size. Use the left and right arrow keys to read each bar."
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={(event) => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!step) return;
            event.preventDefault();
            setActive(Math.min(Math.max((active ?? busiest) + step, 0), bins.length - 1));
          }}
        >
          {bins.map((bin, index) => (
            <li
              key={`${bin.bin_min}-${bin.bin_max}`}
              className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
              aria-label={`${bin.count} trades between ${formatCurrency(bin.bin_min)} and ${formatCurrency(bin.bin_max)}`}
            >
              {bin.count > 0 && (
                <>
                  <span
                    className={`num text-xs ${index === (active ?? busiest) ? 'font-semibold text-ink' : 'text-muted'}`}
                    aria-hidden="true"
                  >
                    {bin.count}
                  </span>
                  <span
                    className={`grow-y w-[72%] max-w-16 origin-bottom rounded-t-md transition-opacity duration-150 ${
                      bin.is_positive ? 'bar-up' : 'bar-down-flat'
                    } ${index === (active ?? busiest) ? '' : 'opacity-70'}`}
                    style={{
                      height: `${Math.max((bin.count / max) * 88, 2)}%`,
                      animationDelay: `${index * 18}ms`,
                    }}
                    aria-hidden="true"
                  />
                </>
              )}
            </li>
          ))}
        </ul>
        </div>
      )}
      {bins.length > 0 && (
        <div className="num mt-2 flex text-xs text-muted" aria-hidden="true">
          {bins.map((bin, index) => (
            <span
              key={bin.bin_min}
              className={`min-w-0 flex-1 whitespace-nowrap text-center ${index % labelEvery === 0 ? '' : 'invisible'}`}
            >
              {formatCompactInr(Math.round(bin.bin_min))}
            </span>
          ))}
        </div>
      )}
    </Card>
  );
};
