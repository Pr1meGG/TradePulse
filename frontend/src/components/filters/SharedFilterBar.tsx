import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { accountsApi } from '../../api/accountsApi';
import { filtersOf, useFilterStore } from '../../stores/useFilterStore';
import { TradeFilterBar } from '../journal/TradeFilterBar';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';

interface SharedFilterBarProps {
  accountId: string;
  title?: string;
  /** A short line under the title. */
  note?: ReactNode;
  exportCsv?: { onClick: () => void; isExporting: boolean; disabled: boolean };
}

/** The same filters, in the same place, on the dashboard, ledger and analytics. */
export function SharedFilterBar({ accountId, title, note, exportCsv }: SharedFilterBarProps) {
  const filters = useFilterStore((state) => filtersOf(state, accountId));
  const { change, reset } = useFilterStore.getState();
  const { data: account } = useQuery({
    queryKey: ['account', accountId],
    queryFn: () => accountsApi.getAccount(accountId),
  });

  return (
    <div className="contents lg:flex lg:items-start lg:gap-5">
      {title && (
        <div className="flex min-h-10 shrink-0 items-baseline justify-between gap-4 lg:flex-col lg:items-start lg:justify-center lg:gap-0">
          <h1 className="text-2xl font-semibold leading-tight tracking-tight text-ink lg:text-xl lg:leading-6">
            {title}
          </h1>
          {note}
        </div>
      )}
      <TradeFilterBar
        key={accountId}
        accountId={accountId}
        filters={filters}
        timezone={account?.source_timezone}
        onFilterChange={(updates) => change(accountId, updates)}
        onResetFilters={() => reset(accountId)}
        exportCsv={exportCsv}
      />
    </div>
  );
}

export function NoMatches({ accountId }: { accountId: string }) {
  return (
    <Card>
      <EmptyState title="No trades match" description="Remove a filter, or clear them all to see the whole book.">
        <Button variant="primary" onClick={() => useFilterStore.getState().reset(accountId)}>
          Clear filters
        </Button>
      </EmptyState>
    </Card>
  );
}
