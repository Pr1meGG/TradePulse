import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { analyticsApi } from '../api/analyticsApi';
import { EquityCurveChart } from '../components/dashboard/EquityCurveChart';
import { DistributionChart } from '../components/dashboard/DistributionChart';
import { BreakdownsSection } from '../components/dashboard/BreakdownsSection';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  formatCurrency,
  formatPercent,
  formatNumber,
} from '../utils/formatters';
import {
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
} from 'lucide-react';

export const AnalyticsView: React.FC = () => {
  const { selectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const [activeTab, setActiveTab] = useState<
    'all' | 'symbol' | 'direction' | 'time' | 'duration' | 'distribution'
  >('all');

  const { data: account } = useQuery({
    queryKey: ['account', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getAccount(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const { data: equityData = [] } = useQuery({
    queryKey: ['analytics', 'equity-curve', selectedAccountId],
    queryFn: () => (selectedAccountId ? analyticsApi.getEquityCurve(selectedAccountId) : []),
    enabled: !!selectedAccountId,
  });

  const { data: directionBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'direction'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'direction') : [],
    enabled: !!selectedAccountId,
  });

  const { data: sessionBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'session'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'session') : [],
    enabled: !!selectedAccountId,
  });

  const { data: dayOfWeekBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'day_of_week'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'day_of_week') : [],
    enabled: !!selectedAccountId,
  });

  const { data: durationBreakdown = [] } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'duration'],
    queryFn: () =>
      selectedAccountId ? analyticsApi.getBreakdowns(selectedAccountId, 'duration') : [],
    enabled: !!selectedAccountId,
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

  const currency = account?.currency || 'USD';
  const hasStartingBalance =
    account?.initial_balance !== null && account?.initial_balance !== undefined;

  const tabs = [
    { id: 'all', label: 'All Diagnostics', icon: Layers },
    { id: 'symbol', label: 'By Symbol', icon: BarChart3 },
    { id: 'direction', label: 'Long vs Short', icon: TrendingUp },
    { id: 'time', label: 'Day & Session', icon: Calendar },
    { id: 'duration', label: 'Duration', icon: Clock },
    { id: 'distribution', label: 'P&L Distribution', icon: PieChart },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#1E2638]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              Performance Diagnostics
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
              {account?.name}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Multi-dimensional risk metrics, execution edges, and behavioral breakdowns
          </p>
        </div>

        {/* Diagnostic Tabs */}
        <div className="flex items-center gap-1 bg-[#0F1420] p-1 rounded-lg border border-[#1E2638] overflow-x-auto text-xs">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-md font-medium transition flex items-center gap-1.5 whitespace-nowrap text-xs ${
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

      {/* Overview / All View */}
      {(activeTab === 'all' || activeTab === 'symbol') && (
        <div className="space-y-6">
          <EquityCurveChart
            data={equityData}
            currency={currency}
            hasStartingBalance={hasStartingBalance}
          />
          <BreakdownsSection accountId={selectedAccountId} currency={currency} />
        </div>
      )}

      {/* Long vs Short Tab */}
      {activeTab === 'direction' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {directionBreakdown.map((item) => {
            const isBuy = item.key === 'BUY';
            const isWin = item.net_pnl > 0;
            return (
              <Card key={item.key}>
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
                  <div className="flex justify-between items-center p-3 rounded-lg bg-[#0A0E17] border border-[#1E2638]">
                    <span className="text-slate-400">Net Realized P&L:</span>
                    <span
                      className={`text-xl font-bold ${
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
                      <span className="text-base font-bold text-slate-200">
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
      {activeTab === 'time' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Day of Week Table */}
          <Card>
            <CardHeader
              title="Day of Week Performance"
              subtitle="Realized P&L aggregated by trading weekday"
              icon={<Calendar className="w-4 h-4" />}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase">
                    <th className="py-2.5 px-3">Day</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win Rate</th>
                    <th className="py-2.5 px-3 text-right">Profit Factor</th>
                    <th className="py-2.5 px-3 text-right">Net P&L</th>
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
                        className={`py-2.5 px-3 text-right font-bold ${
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

          {/* Market Session Table */}
          <Card>
            <CardHeader
              title="Market Session Analysis"
              subtitle="Performance across Asian, London, and New York sessions"
              icon={<Clock className="w-4 h-4" />}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase">
                    <th className="py-2.5 px-3">Session</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win Rate</th>
                    <th className="py-2.5 px-3 text-right">Net P&L</th>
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
                        className={`py-2.5 px-3 text-right font-bold ${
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

      {/* Duration Tab */}
      {activeTab === 'duration' && (
        <Card>
          <CardHeader
            title="Holding Duration Breakdown"
            subtitle="Profitability distribution categorized by trade holding duration"
            icon={<Clock className="w-4 h-4" />}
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
                  <th className="py-2.5 px-3 text-right">Net P&L</th>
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
                    <td className="py-2.5 px-3 text-right">
                      {formatCurrency(item.avg_trade, currency, true)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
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
      {activeTab === 'distribution' && (
        <div>
          <DistributionChart accountId={selectedAccountId} currency={currency} />
        </div>
      )}
    </div>
  );
};
