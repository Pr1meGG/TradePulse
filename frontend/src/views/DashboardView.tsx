import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { analyticsApi } from '../api/analyticsApi';
import { KPIHeader } from '../components/dashboard/KPIHeader';
import { EquityCurveChart } from '../components/dashboard/EquityCurveChart';
import { PerformanceCalendar } from '../components/dashboard/PerformanceCalendar';
import { BreakdownsSection } from '../components/dashboard/BreakdownsSection';
import { DistributionChart } from '../components/dashboard/DistributionChart';
import { RecentTradesTable } from '../components/dashboard/RecentTradesTable';
import { Button } from '../components/ui/Button';
import { UploadCloud, Plus, AlertCircle, PlusCircle, Wallet } from 'lucide-react';

interface DashboardViewProps {
  onNavigate: (view: string) => void;
  onSelectTrade: (tradeId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate, onSelectTrade }) => {
  const {
    selectedAccountId,
    setCreateAccountModalOpen,
    setAddTradeModalOpen,
    setCapitalEventsModalOpen,
  } = useAccountStore();

  const { data: account } = useQuery({
    queryKey: ['account', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getAccount(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const { data: summary, isLoading: isSummaryLoading } = useQuery({
    queryKey: ['analytics', 'summary', selectedAccountId],
    queryFn: () => (selectedAccountId ? analyticsApi.getSummary(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const { data: equityData = [] } = useQuery({
    queryKey: ['analytics', 'equity-curve', selectedAccountId],
    queryFn: () => (selectedAccountId ? analyticsApi.getEquityCurve(selectedAccountId) : []),
    enabled: !!selectedAccountId,
  });

  if (!selectedAccountId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-bold text-slate-100">No Trading Account Selected</h2>
          <p className="text-xs text-slate-400">
            Create or select a trading book to view performance analytics, journal entries, and import executions.
          </p>
        </div>
        <Button onClick={() => setCreateAccountModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Create Trading Account</span>
        </Button>
      </div>
    );
  }

  const hasTrades = summary && summary.total_trades > 0;
  const currency = account?.currency || 'USD';
  const hasStartingBalance = account?.initial_balance !== null && account?.initial_balance !== undefined;

  return (
    <div className="space-y-6">
      {/* Account Info Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#1E2638]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              {account?.name || 'Trading Dashboard'}
            </h1>
            {account?.broker && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
                {account.broker}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time financial performance, equity progression, and execution metrics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setAddTradeModalOpen(true)}
            leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
          >
            Add Trade
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCapitalEventsModalOpen(true)}
            leftIcon={<Wallet className="w-3.5 h-3.5 text-indigo-400" />}
          >
            Capital
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('imports')}
            leftIcon={<UploadCloud className="w-3.5 h-3.5 text-blue-400" />}
          >
            Import
          </Button>
        </div>
      </div>

      {/* KPI HUD */}
      <KPIHeader
        summary={summary || null}
        currency={currency}
        hasStartingBalance={hasStartingBalance}
        isLoading={isSummaryLoading}
      />

      {/* Main Grid: Equity Curve & Distribution / Calendar */}
      {!hasTrades && !isSummaryLoading ? (
        <div className="rounded-xl border border-dashed border-[#1E2638] bg-[#0F1420]/50 p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-indigo-500/10 border border-indigo-500/20 mx-auto flex items-center justify-center text-indigo-400">
            <PlusCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-sm font-semibold text-slate-200">No Trading History Logged Yet</h3>
            <p className="text-xs text-slate-400">
              Register your latest closed trade manually in 5 seconds or upload an MT4/MT5 trade history file to compute performance metrics.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Button
              variant="primary"
              onClick={() => setAddTradeModalOpen(true)}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Register Trade
            </Button>
            <Button
              variant="outline"
              onClick={() => onNavigate('imports')}
              leftIcon={<UploadCloud className="w-4 h-4" />}
            >
              Upload Trade File
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <EquityCurveChart
                data={equityData}
                currency={currency}
                hasStartingBalance={hasStartingBalance}
              />
            </div>
            <div>
              <DistributionChart accountId={selectedAccountId} currency={currency} />
            </div>
          </div>

          {/* Calendar & Recent Trades */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PerformanceCalendar
              accountId={selectedAccountId}
              currency={currency}
              onSelectDay={(_date) => {
                onNavigate('trades');
              }}
            />
            <RecentTradesTable
              accountId={selectedAccountId}
              currency={currency}
              onSelectTrade={onSelectTrade}
              onViewAllTrades={() => onNavigate('trades')}
            />
          </div>

          {/* Breakdown Analytics */}
          <div>
            <BreakdownsSection accountId={selectedAccountId} currency={currency} />
          </div>
        </>
      )}
    </div>
  );
};
