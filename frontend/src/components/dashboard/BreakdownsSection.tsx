import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import type { BreakdownDimension } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { formatCurrency, formatPercent, formatNumber } from '../../utils/formatters';
import { BarChart2 } from 'lucide-react';

interface BreakdownsSectionProps {
  accountId: string;
  currency?: string;
  showDuration?: boolean;
}

export const BreakdownsSection: React.FC<BreakdownsSectionProps> = ({
  accountId,
  currency = 'INR',
  showDuration = false,
}) => {
  const [dimension, setDimension] = useState<BreakdownDimension>('symbol');

  const activeDimension: BreakdownDimension =
    dimension === 'duration' && !showDuration ? 'symbol' : dimension;

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['analytics', 'breakdowns', accountId, activeDimension],
    queryFn: () => analyticsApi.getBreakdowns(accountId, activeDimension),
    enabled: !!accountId,
  });

  const dimensions: Array<{ id: BreakdownDimension; label: string }> = [
    { id: 'symbol', label: 'By Symbol' },
    { id: 'direction', label: 'Long vs Short' },
    { id: 'strategy', label: 'By Strategy' },
    { id: 'result', label: 'By Exit Result' },
    { id: 'day_of_week', label: 'Day of Week' },
    { id: 'session', label: 'Market Session' },
    ...(showDuration ? [{ id: 'duration' as BreakdownDimension, label: 'Trade Duration' }] : []),
  ];

  return (
    <Card className="p-4 sm:p-5">
      <CardHeader
        title="Performance Breakdown"
        subtitle="Multi-dimensional execution diagnostics"
        icon={<BarChart2 className="w-4 h-4 text-blue-400" />}
        className="flex-wrap"
        action={
          <div className="flex flex-wrap items-center gap-1 bg-[#161D2E] p-1 rounded-lg border border-[#1E2638] text-xs">
            {dimensions.map((dim) => (
              <button
                key={dim.id}
                type="button"
                onClick={() => setDimension(dim.id)}
                className={`px-2.5 py-1 rounded-md transition whitespace-nowrap ${
                  activeDimension === dim.id
                    ? 'bg-blue-600 text-white font-medium shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {dim.label}
              </button>
            ))}
          </div>
        }
      />

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading breakdown data...</div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No breakdown items available.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3">Segment</th>
                <th className="py-2.5 px-3 text-right">Trades</th>
                <th className="py-2.5 px-3 text-right">W / L</th>
                <th className="py-2.5 px-3 text-right">Win Rate</th>
                <th className="py-2.5 px-3 text-right">Profit Factor</th>
                <th className="py-2.5 px-3 text-right">Avg Trade</th>
                <th className="py-2.5 px-3 text-right">Net P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2638]/60 font-mono">
              {items.map((item) => {
                const isProfitable = item.net_pnl > 0;
                const isLoss = item.net_pnl < 0;

                return (
                  <tr
                    key={item.key}
                    className="hover:bg-[#161D2E]/60 transition text-slate-200"
                  >
                    <td className="py-2.5 px-3 font-sans font-medium text-slate-100 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500/80"></span>
                      <span>{item.label}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {item.total_trades}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400 text-[11px]">
                      <span className="text-emerald-400">{item.winning_trades}W</span>
                      {' / '}
                      <span className="text-rose-400">{item.losing_trades}L</span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span
                        className={`font-semibold ${
                          item.win_rate >= 50 ? 'text-emerald-400' : 'text-slate-300'
                        }`}
                      >
                        {formatPercent(item.win_rate, 1)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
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
                      className={`py-2.5 px-3 text-right font-bold ${
                        isProfitable
                          ? 'text-emerald-400'
                          : isLoss
                          ? 'text-rose-400'
                          : 'text-slate-400'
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
      )}
    </Card>
  );
};
