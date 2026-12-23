import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Maximize2, Minimize2, Plus, Upload } from 'lucide-react';
import { useAccountStore } from '../stores/useAccountStore';
import { START_PANELS, usePreferencesStore } from '../stores/usePreferencesStore';
import { analyticsApi } from '../api/analyticsApi';
import type { LedgerFilter } from '../types/trade';
import { NoMatches, SharedFilterBar } from '../components/filters/SharedFilterBar';
import { keepBook, useScope } from '../components/filters/useScope';
import { StrategyBreakdownSection } from '../components/analytics/StrategyBreakdownSection';
import { KPIHeader } from '../components/dashboard/KPIHeader';
import { EquityCurveChart } from '../components/dashboard/EquityCurveChart';
import { ExitResultSummary } from '../components/dashboard/ExitResultSummary';
import { PerformanceCalendar } from '../components/dashboard/PerformanceCalendar';
import { RecentTradesTable } from '../components/dashboard/RecentTradesTable';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState, NoAccountState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Tabs } from '../components/ui/Tabs';

interface DashboardViewProps {
  onNavigate: (view: string) => void;
  onSelectTrade: (tradeId: string) => void;
  onOpenTrades: (filter: LedgerFilter) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectTrade,
  onOpenTrades,
}) => {
  const { selectedAccountId, setAddTradeModalOpen } = useAccountStore();
  const [panel, setPanel] = useState(() => usePreferencesStore.getState().startPanel);
  const [isFocused, setIsFocused] = useState(false);

  const scope = useScope(selectedAccountId);

  const {
    data: summary,
    isLoading: isSummaryLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['analytics', 'summary', selectedAccountId, ...scope.key],
    queryFn: () => (selectedAccountId ? analyticsApi.getSummary(selectedAccountId, scope.params) : null),
    placeholderData: keepBook(selectedAccountId),
    enabled: !!selectedAccountId,
  });

  const { data: equityData = [], isLoading: isEquityLoading } = useQuery({
    queryKey: ['analytics', 'equity-curve', selectedAccountId, ...scope.key],
    queryFn: () => (selectedAccountId ? analyticsApi.getEquityCurve(selectedAccountId, scope.params) : []),
    placeholderData: keepBook(selectedAccountId),
    enabled: !!selectedAccountId,
  });

  if (!selectedAccountId) {
    return (
      <NoAccountState description="A book keeps one account's trades, tags and results together." />
    );
  }

  if (isError) {
    return (
      <Card>
        <EmptyState
          title="Results could not be loaded"
          description="The TradePulse server did not answer. Check that it is running, then try again."
        >
          <Button variant="primary" onClick={() => void refetch()}>
            Try again
          </Button>
        </EmptyState>
      </Card>
    );
  }

  if (!isSummaryLoading && summary?.total_trades === 0) {
    if (scope.isFiltered) {
      return (
        <div className="page">
          <SharedFilterBar accountId={selectedAccountId} />
          <NoMatches accountId={selectedAccountId} />
        </div>
      );
    }
    return (
      <Card>
        <EmptyState
          title="Log your first trade"
          description="After a few trades you can compare strategies and see how losses build up."
        >
          <Button
            variant="primary"
            onClick={() => setAddTradeModalOpen(true)}
            leftIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            Log a trade
          </Button>
          <Button
            variant="outline"
            onClick={() => onNavigate('imports')}
            leftIcon={<Upload className="size-4" aria-hidden="true" />}
          >
            Import a statement
          </Button>
        </EmptyState>
      </Card>
    );
  }

  const FocusIcon = isFocused ? Minimize2 : Maximize2;

  return (
    <div className="page">
      <SharedFilterBar accountId={selectedAccountId} />
      {!isFocused && (
        <KPIHeader
          summary={summary || null}
          isLoading={isSummaryLoading}
          onSelectResult={(result) => onOpenTrades({ result })}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        <Tabs label="Dashboard panel" options={START_PANELS} value={panel} onChange={setPanel} />
        <div className="hidden shrink-0 fit:block">
        <Button
          variant="ghost"
          aria-pressed={isFocused}
          onClick={() => setIsFocused((focused) => !focused)}
          leftIcon={<FocusIcon className="size-4" aria-hidden="true" />}
        >
          {isFocused ? 'Show summary' : 'Focus'}
        </Button>
        </div>
      </div>

      <div key={panel} className="panel enter-rise fit:min-h-72">
        {panel === 'equity' &&
          (isEquityLoading ? (
            <Skeleton label="Loading your equity chart…" className="h-96 w-full rounded-xl fit:h-full" />
          ) : (
            <EquityCurveChart data={equityData} />
          ))}
        {panel === 'calendar' && (
          <PerformanceCalendar accountId={selectedAccountId} onSelectDay={(day) => onOpenTrades({ day })} />
        )}
        {panel === 'exits' && <ExitResultSummary accountId={selectedAccountId} />}
        {panel === 'strategies' && (
          <StrategyBreakdownSection accountId={selectedAccountId} onOpenTrades={onOpenTrades} />
        )}
        {panel === 'latest' && (
          <RecentTradesTable
            accountId={selectedAccountId}
            onSelectTrade={onSelectTrade}
            onViewAllTrades={() => onNavigate('trades')}
          />
        )}
      </div>
    </div>
  );
};
