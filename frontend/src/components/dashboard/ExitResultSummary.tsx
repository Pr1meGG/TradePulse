import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, Target, TrendingDown, TrendingUp, Hand, HelpCircle } from 'lucide-react';
import { analyticsApi } from '../../api/analyticsApi';
import type { BreakdownItem, ExitResultKey } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { Skeleton } from '../ui/Skeleton';
import { formatCurrency } from '../../utils/formatters';

interface ExitResultSummaryProps {
  accountId: string;
  currency?: string;
}

interface ExitBucketConfig {
  key: ExitResultKey;
  label: string;
  shortHint: string;
  borderClass: string;
  bgClass: string;
  iconClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const CANONICAL_BUCKETS: ExitBucketConfig[] = [
  {
    key: 'TP',
    label: 'TP',
    shortHint: 'Take Profit',
    borderClass: 'border-emerald-500/30',
    bgClass: 'bg-emerald-500/5',
    iconClass: 'text-emerald-400',
    Icon: TrendingUp,
  },
  {
    key: 'SL',
    label: 'SL',
    shortHint: 'Stop Loss',
    borderClass: 'border-rose-500/30',
    bgClass: 'bg-rose-500/5',
    iconClass: 'text-rose-400',
    Icon: TrendingDown,
  },
  {
    key: 'TRAILING_SL',
    label: 'Trailing SL',
    shortHint: 'Protected Exit',
    borderClass: 'border-amber-500/30',
    bgClass: 'bg-amber-500/5',
    iconClass: 'text-amber-400',
    Icon: ShieldAlert,
  },
  {
    key: 'MANUAL_CLOSE',
    label: 'Manual Close',
    shortHint: 'Discretionary',
    borderClass: 'border-indigo-500/30',
    bgClass: 'bg-indigo-500/5',
    iconClass: 'text-indigo-400',
    Icon: Hand,
  },
];

const UNCLASSIFIED_BUCKET: ExitBucketConfig = {
  key: 'UNCLASSIFIED',
  label: 'Unclassified',
  shortHint: 'Legacy rows',
  borderClass: 'border-slate-600/50',
  bgClass: 'bg-slate-800/30',
  iconClass: 'text-slate-400',
  Icon: HelpCircle,
};

export const ExitResultSummary: React.FC<ExitResultSummaryProps> = ({
  accountId,
  currency = 'INR',
}) => {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['analytics', 'breakdowns', accountId, 'result'],
    queryFn: () => analyticsApi.getBreakdowns(accountId, 'result'),
    enabled: !!accountId,
  });

  const itemMap = new Map<string, BreakdownItem>();
  items.forEach((item) => {
    itemMap.set(item.key.toUpperCase(), item);
  });

  const unclassifiedItem = itemMap.get('UNCLASSIFIED');
  const showUnclassified = Boolean(unclassifiedItem && unclassifiedItem.total_trades > 0);
  const buckets = showUnclassified ? [...CANONICAL_BUCKETS, UNCLASSIFIED_BUCKET] : CANONICAL_BUCKETS;

  return (
    <Card className="p-4 sm:p-5">
      <CardHeader
        title="Exit Result Summary"
        subtitle="Account-scoped count and realized Net P&L by exit classification"
        icon={<Target className="w-4 h-4 text-blue-400" />}
        className="mb-3"
      />

      {isLoading ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {CANONICAL_BUCKETS.map((b) => (
            <div key={b.key} className="rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3 space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-12" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`grid grid-cols-2 gap-2.5 sm:grid-cols-4 ${
            showUnclassified ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          }`}
        >
          {buckets.map((bucket) => {
            const data = itemMap.get(bucket.key);
            const count = data?.total_trades ?? 0;
            const netPnl = data?.net_pnl ?? 0;
            const isWin = netPnl > 0;
            const isLoss = netPnl < 0;
            const Icon = bucket.Icon;

            return (
              <div
                key={bucket.key}
                className={`min-w-0 rounded-lg border ${bucket.borderClass} ${bucket.bgClass} p-3 transition`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 truncate">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${bucket.iconClass}`} aria-hidden="true" />
                    <span className="truncate">{bucket.label}</span>
                  </span>
                  <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#0A0E17]/80 border border-[#1E2638] text-slate-200 tabular-nums shrink-0">
                    {count}
                  </span>
                </div>

                <div
                  className={`font-mono text-sm sm:text-base font-bold tabular-nums [overflow-wrap:anywhere] ${
                    isWin
                      ? 'text-emerald-400'
                      : isLoss
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  {formatCurrency(netPnl, currency, true)}
                </div>

                <div className="mt-1 text-[10px] text-slate-400 truncate">
                  {bucket.shortHint}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
