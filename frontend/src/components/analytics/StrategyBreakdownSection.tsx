import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Settings, Tags } from 'lucide-react';
import { analyticsApi } from '../../api/analyticsApi';
import type { BreakdownItem } from '../../types/analytics';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { formatCurrency, formatNumber, formatPercent } from '../../utils/formatters';

interface StrategyBreakdownSectionProps {
  accountId: string;
  currency?: string;
  onManageTags?: () => void;
}

export const StrategyBreakdownSection: React.FC<StrategyBreakdownSectionProps> = ({
  accountId,
  currency = 'INR',
  onManageTags,
}) => {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['analytics', 'breakdowns', accountId, 'strategy'],
    queryFn: () => analyticsApi.getBreakdowns(accountId, 'strategy'),
    enabled: !!accountId,
  });

  return (
    <Card className="p-4 sm:p-5">
      <CardHeader
        title="Strategy Performance"
        subtitle="Account-scoped breakdown by assigned trade strategy (dimension=strategy)"
        icon={<Tags className="w-4 h-4 text-blue-400" />}
        className="flex-wrap"
        action={
          onManageTags ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onManageTags}
              leftIcon={<Settings className="w-3.5 h-3.5 text-slate-400" />}
            >
              Manage Tags in Settings
            </Button>
          ) : undefined
        }
      />

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          Loading strategy analytics...
        </div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center space-y-2 text-xs text-slate-500">
          <p>No strategy performance data available yet.</p>
          <p className="text-[11px] text-slate-500">
            Assign strategies when registering or editing trades to compare performance here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Net P&L Bar Comparison */}
          <div className="h-56 sm:h-64 w-full rounded-xl border border-[#1E2638] bg-[#0A0E17] p-2 sm:p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={items} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid stroke="#1E2638" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#64748B"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#1E2638' }}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#1E2638' }}
                  width={68}
                  tickFormatter={(v) => formatCurrency(v, currency)}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="2 2" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as BreakdownItem;
                    return (
                      <div className="rounded-lg border border-[#1E2638] bg-[#0F1420] p-2.5 shadow-xl text-xs space-y-1">
                        <div className="font-semibold text-slate-100">{item.label}</div>
                        <div className="font-mono space-y-0.5">
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Net P&amp;L:</span>
                            <span
                              className={
                                item.net_pnl >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                              }
                            >
                              {formatCurrency(item.net_pnl, currency, true)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Trades:</span>
                            <span className="text-slate-200">{item.total_trades}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Win Rate:</span>
                            <span className="text-emerald-400">
                              {formatPercent(item.win_rate, 1)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="net_pnl" radius={[4, 4, 0, 0]}>
                  {items.map((item) => (
                    <Cell
                      key={item.key}
                      fill={item.net_pnl >= 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(239, 68, 68, 0.8)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Responsive Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Strategy</th>
                  <th className="py-2.5 px-3 text-right">Trades</th>
                  <th className="py-2.5 px-3 text-right">W / L</th>
                  <th className="py-2.5 px-3 text-right">Win Rate</th>
                  <th className="py-2.5 px-3 text-right">Profit Factor</th>
                  <th className="py-2.5 px-3 text-right">Avg Trade</th>
                  <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638]/60 font-mono">
                {items.map((item) => {
                  const isWin = item.net_pnl > 0;
                  const isLoss = item.net_pnl < 0;
                  return (
                    <tr key={item.key} className="hover:bg-[#161D2E]/60 transition text-slate-200">
                      <td className="py-2.5 px-3 font-sans font-semibold text-slate-100 whitespace-nowrap">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">
                        {item.total_trades}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[11px] whitespace-nowrap">
                        <span className="text-emerald-400">{item.winning_trades}W</span>
                        {' / '}
                        <span className="text-rose-400">{item.losing_trades}L</span>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        <span
                          className={
                            item.win_rate >= 50 ? 'text-emerald-400 font-semibold' : 'text-slate-300'
                          }
                        >
                          {formatPercent(item.win_rate, 1)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">
                        {item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right tabular-nums whitespace-nowrap ${
                          item.avg_trade > 0
                            ? 'text-emerald-400'
                            : item.avg_trade < 0
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(item.avg_trade, currency, true)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
                          isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(item.net_pnl, currency, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
};
