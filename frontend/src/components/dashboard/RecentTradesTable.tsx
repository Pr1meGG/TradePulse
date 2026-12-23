import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { tradesApi } from '../../api/tradesApi';
import { keepBook, useScope } from '../filters/useScope';
import { Card, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { Pnl } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { formatDay, oneLine } from '../../utils/formatters';
import { ResultBadge, SideBadge } from '../journal/TradeBadges';

interface RecentTradesTableProps {
  accountId: string;
  currency?: string;
  onSelectTrade: (tradeId: string) => void;
  onViewAllTrades: () => void;
}

export const RecentTradesTable: React.FC<RecentTradesTableProps> = ({
  accountId,
  onSelectTrade,
  onViewAllTrades,
}) => {
  const scope = useScope(accountId);
  const { data, isLoading } = useQuery({
    queryKey: ['trades', 'recent', accountId, ...scope.key],
    placeholderData: keepBook(accountId),
    queryFn: () =>
      tradesApi.getTrades({
        ...scope.params,
        account_id: accountId,
        page: 1,
        page_size: 10,
        sort_by: 'close_time',
        sort_order: 'desc',
      }),
    enabled: !!accountId,
  });
  const trades = data?.trades || [];

  return (
    <Card className="panel panel-hug">
      <CardHeader
        title="Latest trades"
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={onViewAllTrades}
            rightIcon={<ArrowRight className="size-4" aria-hidden="true" />}
            className="-my-1.5"
          >
            All trades
          </Button>
        }
      />
      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-10 w-full" />
          ))}
        </div>
      ) : trades.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No trades in this book yet.</p>
      ) : (
        <ul className="panel-body -mx-2 divide-y divide-rule">
          {trades.map((trade) => (
            <li key={trade.id}>
              <button
                type="button"
                onClick={() => onSelectTrade(trade.id)}
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-2 py-2.5 text-left outline-offset-[-2px] transition-colors duration-100 hover:bg-hover sm:grid-cols-[minmax(0,1.2fr)_4.5rem_6.5rem_7.5rem]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {trade.symbol || formatDay(trade.close_time)}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {[
                      trade.symbol && formatDay(trade.close_time),
                      trade.strategy,
                      trade.annotation?.notes && oneLine(trade.annotation.notes),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </span>
                <span className="hidden sm:block">
                  <SideBadge tradeType={trade.trade_type} />
                </span>
                <span className="hidden sm:block">
                  <ResultBadge result={trade.result} />
                </span>
                <Pnl value={trade.net_pnl} className="text-right text-sm font-semibold" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
