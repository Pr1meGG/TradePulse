import React, { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useAccountStore } from './stores/useAccountStore';
import { accountsApi } from './api/accountsApi';
import { AppLayout } from './components/layout/AppLayout';
import { ToastContainer } from './components/ui/ToastContainer';
import { CreateAccountModal } from './components/account/CreateAccountModal';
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
  const [activeView, setActiveView] = useState<'dashboard' | 'trades' | 'imports' | 'analytics' | 'tags' | 'settings'>('dashboard');
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);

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

  const handleSelectTrade = (tradeId: string | null) => {
    setSelectedTradeId(tradeId);
    if (tradeId && activeView !== 'trades') {
      setActiveView('trades');
    }
  };

  return (
    <AppLayout activeView={activeView} onNavigate={(view) => setActiveView(view as any)}>
      {activeView === 'dashboard' && (
        <DashboardView
          onNavigate={(v) => setActiveView(v as any)}
          onSelectTrade={handleSelectTrade}
        />
      )}
      {activeView === 'trades' && (
        <TradesView
          selectedTradeId={selectedTradeId}
          onSelectTrade={setSelectedTradeId}
        />
      )}
      {activeView === 'imports' && <ImportsView />}
      {activeView === 'analytics' && <AnalyticsView />}
      {activeView === 'tags' && <TagsView />}
      {activeView === 'settings' && <SettingsView />}

      <CreateAccountModal />
      <ToastContainer />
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
