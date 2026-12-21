import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { analyticsApi } from '../api/analyticsApi';
import { RadarScorecard } from '../components/analytics/RadarScorecard';
import { StrategyBreakdownSection } from '../components/analytics/StrategyBreakdownSection';
import { EquityCurveChart } from '../components/dashboard/EquityCurveChart';
import { ExitResultSummary } from '../components/dashboard/ExitResultSummary';
import { DistributionChart } from '../components/dashboard/DistributionChart';
import { PerformanceCalendar } from '../components/dashboard/PerformanceCalendar';
import { BreakdownsSection } from '../components/dashboard/BreakdownsSection';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  formatCurrency,
  formatPercent,
  formatNumber,
} from '../utils/formatters';
import {
  Award,
  BarChart3,
  TrendingUp,
  PieChart,
  Calendar,
  Clock,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle,
  Plus,
  Tags,
} from 'lucide-react';

export type AnalyticsViewMode = 'analytics' | 'performance' | 'distribution' | 'strategies';

interface AnalyticsViewProps {
  mode?: AnalyticsViewMode;
  onNavigate?: (destination: string) => void;
}

type AnalyticsTabId =
  | 'all'
  | 'scorecard'
  | 'strategy'
  | 'calendar'
  | 'distribution'
  | 'symbol'
  | 'direction'
  | 'time'
  | 'duration';

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  mode = 'analytics',
  onNavigate,
}) => {
  const { selectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const [activeTab, setActiveTab] = useState<AnalyticsTabId>('all');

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
    enabled: !!selectedAccountId && mode === 'analytics',
  });

  const { data: directionBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'direction'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'direction') : [],
    enabled: !!selectedAccountId && mode === 'analytics' && activeTab === 'direction',
  });

  const { data: sessionBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'session'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'session') : [],
    enabled: !!selectedAccountId && mode === 'analytics' && activeTab === 'time',
  });

  const { data: dayOfWeekBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'day_of_week'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'day_of_week') : [],
    enabled: !!selectedAccountId && mode === 'analytics' && activeTab === 'time',
  });

  const { data: durationBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'duration'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'duration') : [],
    enabled: !!selectedAccountId && (mode === 'analytics' || mode === 'performance'),
  });

  if (!selectedAccountId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-bold text-slate-100">No Account Selected</h2>
          <p className="text-xs text-slate-400">
            Select or create a trading book to inspect deep-dive diagnostics.
          </p>
        </div>
        <Button onClick={() => setCreateAccountModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Create Account</span>
        </Button>
      </div>
    );
  }

  const currency = 'INR';
  const hasRealDuration = Boolean(
    summary?.avg_duration_seconds &&
      summary.avg_duration_seconds > 0 &&
      durationBreakdown.some((item) => item.key !== 'N/A (Manual)' && item.total_trades > 0)
  );

  // Focused destination: Performance (calendar + breakdowns)
  if (mode === 'performance') {
    return (
      <div className="min-w-0 space-y-5">
        <div className="pb-2 border-b border-[#1E2638]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              Performance Calendar &amp; Breakdowns
            </h1>
            {account?.name && (
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
                {account.name}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Daily realized P&amp;L calendar paired with multi-dimensional execution breakdowns
          </p>
        </div>

        <PerformanceCalendar
          accountId={selectedAccountId}
          currency={currency}
          onSelectDay={() => onNavigate?.('trades')}
        />

        <BreakdownsSection
          accountId={selectedAccountId}
          currency={currency}
          showDuration={hasRealDuration}
        />
      </div>
    );
  }

  // Focused destination: Distribution
  if (mode === 'distribution') {
    return (
      <div className="min-w-0 space-y-5">
        <div className="pb-2 border-b border-[#1E2638]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              P&amp;L Distribution
            </h1>
            {account?.name && (
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
                {account.name}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Realized profit and loss histogram and exit result classification summary
          </p>
        </div>

        <DistributionChart accountId={selectedAccountId} currency={currency} />
        <ExitResultSummary accountId={selectedAccountId} currency={currency} />
      </div>
    );
  }

  // Focused destination: Strategies analytics via dimension=strategy with tag management via Settings
  if (mode === 'strategies') {
    return (
      <div className="min-w-0 space-y-5">
        <div className="pb-2 border-b border-[#1E2638]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              Strategy Analytics
            </h1>
            {account?.name && (
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
                {account.name}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Performance metrics grouped by assigned strategy. Manage playbook tags in Settings.
          </p>
        </div>

        <StrategyBreakdownSection
          accountId={selectedAccountId}
          currency={currency}
          onManageTags={onNavigate ? () => onNavigate('settings') : undefined}
        />

        <ExitResultSummary accountId={selectedAccountId} currency={currency} />
      </div>
    );
  }

  const tabs: Array<{
    id: AnalyticsTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', label: 'All Analytics', icon: Layers },
    { id: 'scorecard', label: 'Radar Scorecard', icon: Award },
    { id: 'strategy', label: 'Strategies', icon: Tags },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'distribution', label: 'Distribution', icon: PieChart },
    { id: 'symbol', label: 'By Symbol', icon: BarChart3 },
    { id: 'direction', label: 'Long vs Short', icon: TrendingUp },
    { id: 'time', label: 'Day & Session', icon: Clock },
    ...(hasRealDuration
      ? [{ id: 'duration' as AnalyticsTabId, label: 'Duration', icon: Clock }]
      : []),
  ];

  const effectiveTab: AnalyticsTabId =
    activeTab === 'duration' && !hasRealDuration ? 'all' : activeTab;

  return (
    <div className="min-w-0 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 pb-2 border-b border-[#1E2638]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              Performance Diagnostics
            </h1>
            {account?.name && (
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
                {account.name}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Full radar scorecard, strategy analytics, calendar, distribution, and execution breakdowns
          </p>
        </div>

        {/* Diagnostic Tabs */}
        <div className="flex max-w-full items-center gap-1 bg-[#0F1420] p-1 rounded-lg border border-[#1E2638] overflow-x-auto text-xs">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md font-medium transition flex items-center gap-1.5 whitespace-nowrap text-xs shrink-0 ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#161D2E]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* All Analytics View: full radar scorecard, strategy, calendar, distribution, exit results, curve & breakdowns */}
      {effectiveTab === 'all' && (
        <div className="min-w-0 space-y-5">
          <RadarScorecard
            summary={summary || null}
            currency={currency}
            isLoading={isSummaryLoading}
          />
          <ExitResultSummary accountId={selectedAccountId} currency={currency} />
          <StrategyBreakdownSection
            accountId={selectedAccountId}
            currency={currency}
            onManageTags={onNavigate ? () => onNavigate('settings') : undefined}
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
            <div className="min-w-0 lg:col-span-7">
              <PerformanceCalendar
                accountId={selectedAccountId}
                currency={currency}
                onSelectDay={() => onNavigate?.('trades')}
              />
            </div>
            <div className="min-w-0 lg:col-span-5">
              <DistributionChart accountId={selectedAccountId} currency={currency} />
            </div>
          </div>
          <EquityCurveChart data={equityData} currency={currency} />
          <BreakdownsSection
            accountId={selectedAccountId}
            currency={currency}
            showDuration={hasRealDuration}
          />
        </div>
      )}

      {/* Scorecard Tab */}
      {effectiveTab === 'scorecard' && (
        <RadarScorecard
          summary={summary || null}
          currency={currency}
          isLoading={isSummaryLoading}
        />
      )}

      {/* Strategy Tab */}
      {effectiveTab === 'strategy' && (
        <StrategyBreakdownSection
          accountId={selectedAccountId}
          currency={currency}
          onManageTags={onNavigate ? () => onNavigate('settings') : undefined}
        />
      )}

      {/* Calendar Tab */}
      {effectiveTab === 'calendar' && (
        <PerformanceCalendar
          accountId={selectedAccountId}
          currency={currency}
          onSelectDay={() => onNavigate?.('trades')}
        />
      )}

      {/* Symbol Tab */}
      {effectiveTab === 'symbol' && (
        <div className="min-w-0 space-y-5">
          <EquityCurveChart data={equityData} currency={currency} />
          <BreakdownsSection
            accountId={selectedAccountId}
            currency={currency}
            showDuration={hasRealDuration}
          />
        </div>
      )}

      {/* Long vs Short Tab */}
      {effectiveTab === 'direction' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
          {directionBreakdown.map((item) => {
            const isBuy = item.key === 'BUY';
            const isWin = item.net_pnl > 0;
            return (
              <Card key={item.key} className="p-4 sm:p-5">
                <CardHeader
                  title={`${isBuy ? 'Long (BUY)' : 'Short (SELL)'} Executions`}
                  subtitle={`Performance profile for ${item.label} orders`}
                  icon={
                    isBuy ? (
                      <ArrowUpRight className="w-4 h-4 text-blue-400" />
                    ) : (
                      <ArrowDownRight className="w-4 h-4 text-purple-400" />
                    )
                  }
                />
                <div className="space-y-4 pt-2 font-mono text-xs">
                  <div className="flex flex-wrap justify-between items-center gap-2 p-3 rounded-lg bg-[#0A0E17] border border-[#1E2638]">
                    <span className="text-slate-400">Net Realized P&amp;L:</span>
                    <span
                      className={`text-lg sm:text-xl font-bold [overflow-wrap:anywhere] ${
                        isWin ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(item.net_pnl, currency, true)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-3 rounded-lg bg-[#0A0E17] border border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Total Trades</span>
                      <span className="text-base font-bold text-slate-100">
                        {item.total_trades}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0A0E17] border border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Win Rate</span>
                      <span className="text-base font-bold text-emerald-400">
                        {formatPercent(item.win_rate, 1)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0A0E17] border border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Profit Factor</span>
                      <span className="text-base font-bold text-slate-200">
                        {item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0A0E17] border border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Average Trade</span>
                      <span className="text-base font-bold text-slate-200 [overflow-wrap:anywhere]">
                        {formatCurrency(item.avg_trade, currency, true)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Day & Session Tab */}
      {effectiveTab === 'time' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
          <Card className="p-4 sm:p-5">
            <CardHeader
              title="Day of Week Performance"
              subtitle="Realized P&L aggregated by trading weekday"
              icon={<Calendar className="w-4 h-4 text-blue-400" />}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase">
                    <th className="py-2.5 px-3">Day</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win Rate</th>
                    <th className="py-2.5 px-3 text-right">Profit Factor</th>
                    <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2638]/50 font-mono">
                  {dayOfWeekBreakdown.map((item) => (
                    <tr key={item.key} className="hover:bg-[#161D2E]/60 text-slate-300">
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-100">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-3 text-right">{item.total_trades}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-400">
                        {formatPercent(item.win_rate, 1)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                          item.net_pnl > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatCurrency(item.net_pnl, currency, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader
              title="Market Session Analysis"
              subtitle="Performance across Asian, London, and New York sessions"
              icon={<Clock className="w-4 h-4 text-blue-400" />}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase">
                    <th className="py-2.5 px-3">Session</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win Rate</th>
                    <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2638]/50 font-mono">
                  {sessionBreakdown.map((item) => (
                    <tr key={item.key} className="hover:bg-[#161D2E]/60 text-slate-300">
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-100">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-3 text-right">{item.total_trades}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-400">
                        {formatPercent(item.win_rate, 1)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                          item.net_pnl > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatCurrency(item.net_pnl, currency, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Duration Tab (only rendered when broker duration timestamps exist) */}
      {effectiveTab === 'duration' && hasRealDuration && (
        <Card className="p-4 sm:p-5">
          <CardHeader
            title="Holding Duration Breakdown"
            subtitle="Profitability distribution categorized by trade holding duration"
            icon={<Clock className="w-4 h-4 text-blue-400" />}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase">
                  <th className="py-2.5 px-3">Duration Bucket</th>
                  <th className="py-2.5 px-3 text-right">Trades</th>
                  <th className="py-2.5 px-3 text-right">Win Rate</th>
                  <th className="py-2.5 px-3 text-right">Profit Factor</th>
                  <th className="py-2.5 px-3 text-right">Avg Trade</th>
                  <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638]/50 font-mono">
                {durationBreakdown.map((item) => (
                  <tr key={item.key} className="hover:bg-[#161D2E]/60 text-slate-300">
                    <td className="py-2.5 px-3 font-sans font-medium text-slate-100">
                      {item.label}
                    </td>
                    <td className="py-2.5 px-3 text-right">{item.total_trades}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-400">
                      {formatPercent(item.win_rate, 1)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {formatCurrency(item.avg_trade, currency, true)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                        item.net_pnl > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(item.net_pnl, currency, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Distribution Tab */}
      {effectiveTab === 'distribution' && (
        <div className="min-w-0 space-y-5">
          <DistributionChart accountId={selectedAccountId} currency={currency} />
          <ExitResultSummary accountId={selectedAccountId} currency={currency} />
        </div>
      )}
    </div>
  );
};
