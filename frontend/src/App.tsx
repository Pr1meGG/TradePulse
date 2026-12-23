import React, { lazy, Suspense, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useAccountStore } from './stores/useAccountStore';
import { accountsApi } from './api/accountsApi';
import { AppLayout } from './components/layout/AppLayout';
import type { NavDestination, NavNavigateOptions } from './components/layout/navigation';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SessionGate } from './components/session/SessionGate';
import { Skeleton } from './components/ui/Skeleton';
import { useFilterStore } from './stores/useFilterStore';
import { useToastStore } from './stores/useToastStore';
import { usePreferencesStore } from './stores/usePreferencesStore';
import type { LedgerFilter } from './types/trade';
import { setBookTimezone, zonedDayRange } from './utils/formatters';

// Each screen loads the first time it is opened.
const DashboardView = lazy(() =>
  import('./views/DashboardView').then((module) => ({ default: module.DashboardView }))
);
const TradesView = lazy(() =>
  import('./views/TradesView').then((module) => ({ default: module.TradesView }))
);
const ImportsView = lazy(() =>
  import('./views/ImportsView').then((module) => ({ default: module.ImportsView }))
);
const AnalyticsView = lazy(() =>
  import('./views/AnalyticsView').then((module) => ({ default: module.AnalyticsView }))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((module) => ({ default: module.SettingsView }))
);
const QuickJump = lazy(() => import('./components/layout/QuickJump'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const AppContent: React.FC = () => {
  const [activeDestination, setActiveDestination] = useState<NavDestination>('dashboard');
  const [overviewResetKey, setOverviewResetKey] = useState(0);
  const [selectedTrade, setSelectedTrade] = useState<{
    accountId: string;
    tradeId: string;
  } | null>(null);

  const { selectedAccountId, setSelectedAccountId, isQuickJumpOpen, setQuickJumpOpen } =
    useAccountStore();
  // The formatters read this switch, so every screen redraws when it changes.
  usePreferencesStore((state) => state.hideAmounts);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      // Never on top of a form or drawer that is already open.
      if (!document.querySelector('[role="dialog"]')) setQuickJumpOpen(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setQuickJumpOpen]);

  // Fetch accounts list and auto-select initial account if none selected
  const { data: accounts = [], isSuccess: hasLoadedAccounts } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => accountsApi.getAccounts(),
  });

  useEffect(() => {
    if (accounts.length > 0) {
      if (!selectedAccountId || !accounts.some((a) => a.id === selectedAccountId)) {
        setSelectedAccountId(accounts[0].id);
      }
    } else if (hasLoadedAccounts && selectedAccountId) {
      // The remembered book is gone and there is no other.
      setSelectedAccountId(null);
    }
  }, [accounts, hasLoadedAccounts, selectedAccountId, setSelectedAccountId]);

  const selectedTradeId =
    selectedTrade && selectedAccountId && selectedTrade.accountId === selectedAccountId
      ? selectedTrade.tradeId
      : null;

  const setSelectedTradeId = (tradeId: string | null) => {
    setSelectedTrade(
      tradeId && selectedAccountId ? { accountId: selectedAccountId, tradeId } : null
    );
  };

  const handleNavigate = (destination: NavDestination | string, _options?: NavNavigateOptions) => {
    let next: NavDestination;
    if (
      destination === 'dashboard' ||
      destination === 'trades' ||
      destination === 'analytics' ||
      destination === 'imports' ||
      destination === 'tags' ||
      destination === 'settings'
    ) {
      next = destination;
    } else {
      next = 'dashboard';
    }

    if (next === 'dashboard') {
      setSelectedTradeId(null);
      setOverviewResetKey((k) => k + 1);
    }

    useFilterStore.getState().endDrill();
    setActiveDestination(next);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // The calendar groups by the account's timezone, so the ledger must too.
  const accountTimezone = accounts.find((a) => a.id === selectedAccountId)?.source_timezone;
  // Read by the formatters while the screens below draw, like the amounts switch.
  setBookTimezone(accountTimezone);
  const openLedger = (filter: LedgerFilter) => {
    if (!selectedAccountId) return;
    handleNavigate('trades');
    const range = filter.day ? zonedDayRange(filter.day, accountTimezone || 'UTC') : undefined;
    useFilterStore.getState().openDrill(selectedAccountId, {
      ...filter,
      ...(range && { start_date: range.start, end_date: range.end }),
    });
  };

  const handleSelectTrade = (tradeId: string | null) => {
    setSelectedTradeId(tradeId);
    if (tradeId && activeDestination !== 'trades') {
      setActiveDestination('trades');
    }
  };

  return (
    <AppLayout activeDestination={activeDestination} onNavigate={handleNavigate}>
      <ErrorBoundary key={activeDestination}>
      <Suspense fallback={<Skeleton label="Opening the page…" className="h-96 w-full rounded-xl fit:h-full" />}>
      {activeDestination === 'dashboard' && (
        <DashboardView
          key={`dashboard-overview-${overviewResetKey}`}
          onNavigate={handleNavigate}
          onSelectTrade={handleSelectTrade}
          onOpenTrades={openLedger}
        />
      )}
      {activeDestination === 'trades' && (
        <TradesView
          key={`trades-ledger-${selectedAccountId || ''}`}
          selectedTradeId={selectedTradeId}
          onSelectTrade={setSelectedTradeId}
        />
      )}
      {activeDestination === 'imports' && <ImportsView />}
      {activeDestination === 'analytics' && (
        <AnalyticsView onNavigate={handleNavigate} onOpenTrades={openLedger} />
      )}
      {(activeDestination === 'settings' || activeDestination === 'tags') && (
        <SettingsView
          key={activeDestination}
          initialSection={activeDestination === 'tags' ? 'tags' : 'book'}
        />
      )}
      </Suspense>
      </ErrorBoundary>
      {isQuickJumpOpen && (
        <ErrorBoundary
          onError={() => {
            setQuickJumpOpen(false);
            useToastStore.getState().addToast({
              title: 'Quick jump could not be opened',
              description: 'Reload the page and try again.',
              type: 'error',
            });
          }}
        >
        <Suspense fallback={null}>
          <QuickJump
            onClose={() => setQuickJumpOpen(false)}
            onNavigate={handleNavigate}
            onSelectTrade={handleSelectTrade}
          />
        </Suspense>
        </ErrorBoundary>
      )}
    </AppLayout>
  );
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionGate>
        <AppContent />
      </SessionGate>
    </QueryClientProvider>
  );
}

export default App;
