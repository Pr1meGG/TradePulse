import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { analyticsApi } from '../api/analyticsApi';
import { KPIHeader } from '../components/dashboard/KPIHeader';
import { EquityCurveChart } from '../components/dashboard/EquityCurveChart';
import { ExitResultSummary } from '../components/dashboard/ExitResultSummary';
import { PerformanceCalendar } from '../components/dashboard/PerformanceCalendar';
import { BreakdownsSection } from '../components/dashboard/BreakdownsSection';
import { DistributionChart } from '../components/dashboard/DistributionChart';
import { RecentTradesTable } from '../components/dashboard/RecentTradesTable';
import { Button } from '../components/ui/Button';
import { Plus, AlertCircle, PlusCircle } from 'lucide-react';

interface DashboardViewProps {
  onNavigate: (view: string) => void;
  onSelectTrade: (tradeId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate, onSelectTrade }) => {
  const { selectedAccountId, setCreateAccountModalOpen } = useAccountStore();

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
  const currency = 'INR';
  const showDuration = Boolean(summary?.avg_duration_seconds && summary.avg_duration_seconds > 0);
  const manualTradeCount = summary?.manual_trade_count ?? 0;

  return (
    <div className="min-w-0 space-y-4 lg:space-y-5">
      {/* 1. Hero KPI Strip (Net P&L + core metrics, no balance/return %) */}
      <KPIHeader
        summary={summary || null}
        currency={currency}
        isLoading={isSummaryLoading}
      />

      {/* 2. Manual Trade Progress (visible even when empty) */}
      {summary && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E2638] bg-[#0F1420]/70 px-3.5 py-2 text-xs"
          aria-label="Manual trade progress"
        >
          <span className="font-medium text-slate-300 tabular-nums">
            {manualTradeCount} / 100 manual trades entered
          </span>
          <div
            className="h-1.5 w-28 sm:w-44 overflow-hidden rounded-full bg-[#1E2638]"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, (manualTradeCount / 100) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* 3. Main Content */}
      {!hasTrades && !isSummaryLoading ? (
        <div className="rounded-xl border border-dashed border-[#1E2638] bg-[#0F1420]/50 p-8 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-indigo-500/10 border border-indigo-500/20 mx-auto flex items-center justify-center text-indigo-400">
            <PlusCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-sm font-semibold text-slate-200">No trade history yet</h2>
            <p className="text-xs text-slate-400">
              Register a closed trade with + Trade or import an MT4/MT5 or custom journal .xlsx/.csv statement to see your performance.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Cumulative P&L & Drawdown Chart (no tabs, chart-first) */}
          <div className="min-w-0">
            <EquityCurveChart data={equityData} currency={currency} />
          </div>

          {/* Exit Result Summary + Preserved Distribution Chart */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
            <div className="min-w-0 lg:col-span-7">
              <ExitResultSummary accountId={selectedAccountId} currency={currency} />
            </div>
            <div className="min-w-0 lg:col-span-5">
              <DistributionChart accountId={selectedAccountId} currency={currency} />
            </div>
          </div>

          {/* Calendar & Recent Trades */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
            <div className="min-w-0">
              <PerformanceCalendar
                accountId={selectedAccountId}
                currency={currency}
                onSelectDay={() => {
                  onNavigate('trades');
                }}
              />
            </div>
            <div className="min-w-0">
              <RecentTradesTable
                accountId={selectedAccountId}
                currency={currency}
                onSelectTrade={onSelectTrade}
                onViewAllTrades={() => onNavigate('trades')}
              />
            </div>
          </div>

          {/* Breakdown Analytics */}
          <div className="min-w-0">
            <BreakdownsSection
              accountId={selectedAccountId}
              currency={currency}
              showDuration={showDuration}
            />
          </div>
        </>
      )}
    </div>
  );
};
