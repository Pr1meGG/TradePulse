import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useAccountStore } from './stores/useAccountStore';
import { accountsApi } from './api/accountsApi';
import { AppLayout } from './components/layout/AppLayout';
import type { NavDestination, NavNavigateOptions } from './components/layout/navigation';
import { DashboardView } from './views/DashboardView';
import { TradesView } from './views/TradesView';
import { ImportsView } from './views/ImportsView';
import { AnalyticsView } from './views/AnalyticsView';
import { TagsView } from './views/TagsView';
import { SettingsView } from './views/SettingsView';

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
  const [recentTradesResetKey, setRecentTradesResetKey] = useState(0);
  const [selectedTrade, setSelectedTrade] = useState<{
    accountId: string;
    tradeId: string;
  } | null>(null);

  const { selectedAccountId, setSelectedAccountId } = useAccountStore();

  // Fetch accounts list and auto-select initial account if none selected
  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => accountsApi.getAccounts(),
  });

  useEffect(() => {
    if (accounts.length > 0) {
      if (!selectedAccountId || !accounts.some((a) => a.id === selectedAccountId)) {
        setSelectedAccountId(accounts[0].id);
      }
    }
  }, [accounts, selectedAccountId, setSelectedAccountId]);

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
      destination === 'performance' ||
      destination === 'distribution' ||
      destination === 'recent-trades' ||
      destination === 'strategies' ||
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

    if (next === 'recent-trades') {
      setSelectedTradeId(null);
      setRecentTradesResetKey((k) => k + 1);
    }

    setActiveDestination(next);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleSelectTrade = (tradeId: string | null) => {
    setSelectedTradeId(tradeId);
    if (tradeId && activeDestination !== 'trades' && activeDestination !== 'recent-trades') {
      setActiveDestination('trades');
    }
  };

  return (
    <AppLayout activeDestination={activeDestination} onNavigate={handleNavigate}>
      {activeDestination === 'dashboard' && (
        <DashboardView
          key={`dashboard-overview-${overviewResetKey}`}
          onNavigate={handleNavigate}
          onSelectTrade={handleSelectTrade}
        />
      )}
      {(activeDestination === 'trades' || activeDestination === 'recent-trades') && (
        <TradesView
          key={
            activeDestination === 'recent-trades'
              ? `trades-recent-${recentTradesResetKey}-${selectedAccountId || ''}`
              : `trades-ledger-${selectedAccountId || ''}`
          }
          selectedTradeId={selectedTradeId}
          onSelectTrade={setSelectedTradeId}
          preset={activeDestination === 'recent-trades' ? 'recent' : 'ledger'}
        />
      )}
      {activeDestination === 'imports' && <ImportsView />}
      {activeDestination === 'analytics' && (
        <AnalyticsView key="analytics-all" mode="analytics" onNavigate={handleNavigate} />
      )}
      {activeDestination === 'performance' && (
        <AnalyticsView
          key="analytics-performance"
          mode="performance"
          onNavigate={handleNavigate}
        />
      )}
      {activeDestination === 'distribution' && (
        <AnalyticsView
          key="analytics-distribution"
          mode="distribution"
          onNavigate={handleNavigate}
        />
      )}
      {activeDestination === 'strategies' && (
        <AnalyticsView
          key="analytics-strategies"
          mode="strategies"
          onNavigate={handleNavigate}
        />
      )}
      {activeDestination === 'tags' && (
        <TagsView onBackToSettings={() => handleNavigate('settings')} />
      )}
      {activeDestination === 'settings' && <SettingsView onNavigate={handleNavigate} />}
    </AppLayout>
  );
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

export default App;
