import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import { keepBook, useScope } from '../filters/useScope';
import type { ExitResultKey } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { DivergingBar, Pnl } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';

interface ExitResultSummaryProps {
  accountId: string;
  currency?: string;
}

const BUCKETS: Array<{ key: ExitResultKey; label: string; hint: string }> = [
  { key: 'TP', label: 'TP', hint: 'Take profit' },
  { key: 'SL', label: 'SL', hint: 'Stop loss' },
  { key: 'TRAILING_SL', label: 'Trailing SL', hint: 'Stop moved with price' },
  { key: 'MANUAL_CLOSE', label: 'Manual Close', hint: 'Closed by hand' },
  { key: 'UNCLASSIFIED', label: 'Unclassified', hint: 'No exit recorded' },
];

export const ExitResultSummary: React.FC<ExitResultSummaryProps> = ({ accountId }) => {
  const scope = useScope(accountId);
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['analytics', 'breakdowns', accountId, 'result', ...scope.key],
    queryFn: () => analyticsApi.getBreakdowns(accountId, 'result', scope.params),
    placeholderData: keepBook(accountId),
    enabled: !!accountId,
  });

  const byKey = new Map(items.map((item) => [item.key.toUpperCase(), item]));
  const rows = BUCKETS.map((bucket) => ({
    ...bucket,
    count: byKey.get(bucket.key)?.total_trades ?? 0,
    netPnl: byKey.get(bucket.key)?.net_pnl ?? 0,
  })).filter((row) => row.key !== 'UNCLASSIFIED' || row.count > 0);
  const max = Math.max(...rows.map((row) => Math.abs(row.netPnl)));

  return (
    <Card className="panel">
      <CardHeader title="How trades ended" subtitle="Net P&L by exit" />
      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          {BUCKETS.slice(0, 4).map((bucket) => (
            <Skeleton key={bucket.key} className="h-10 w-full" />
          ))}
        </div>
      ) : (
        <ul className="panel-body flex flex-col divide-y divide-rule">
          {rows.map((row) => (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] content-center fit:max-h-28 fit:flex-1 items-center gap-x-4 gap-y-2 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[10rem_minmax(4rem,1fr)_8.5rem]"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink">{row.label}</div>
                <div className="text-xs text-muted">{row.hint}</div>
              </div>
              <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                <DivergingBar value={row.netPnl} max={max} />
              </div>
              <div className="text-right">
                <Pnl value={row.netPnl} className="text-sm font-semibold" />
                <div className="num text-xs text-muted">
                  <span>{row.count}</span> <span>{row.count === 1 ? 'trade' : 'trades'}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
