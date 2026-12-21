import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import type { EquityPoint } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { formatCurrency } from '../../utils/formatters';
import { LineChart as LineChartIcon } from 'lucide-react';

interface EquityCurveChartProps {
  data: EquityPoint[];
  currency?: string;
  hasStartingBalance?: boolean;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  data,
  currency = 'USD',
  hasStartingBalance = false,
}) => {
  const [viewMode, setViewMode] = useState<'cumulative' | 'balance' | 'drawdown'>('cumulative');

  if (!data || data.length === 0) {
    return (
      <Card>
        <CardHeader
          title="Equity & Cumulative P&L Curve"
          subtitle="Chronological trade-by-trade financial performance"
          icon={<LineChartIcon className="w-4 h-4" />}
        />
        <div className="h-64 flex items-center justify-center text-xs text-slate-500">
          No trade data available for this account.
        </div>
      </Card>
    );
  }

  const chartData = data.map((d) => ({
    ...d,
    formattedTime: d.timestamp ? d.timestamp.split('T')[0] : `#${d.index}`,
  }));

  const activeKey =
    viewMode === 'balance' && hasStartingBalance
      ? 'balance'
      : viewMode === 'drawdown'
      ? 'drawdown'
      : 'cumulative_pnl';

  const strokeColor =
    viewMode === 'drawdown'
      ? '#EF4444'
      : chartData[chartData.length - 1]?.cumulative_pnl >= 0
      ? '#10B981'
      : '#EF4444';

  return (
    <Card>
      <CardHeader
        title="Equity & Cumulative P&L Curve"
        subtitle="Chronological trade-by-trade financial progression"
        icon={<LineChartIcon className="w-4 h-4" />}
        action={
          <div className="flex items-center gap-1 bg-[#161D2E] p-1 rounded-lg border border-[#1E2638] text-xs">
            <button
              onClick={() => setViewMode('cumulative')}
              className={`px-2.5 py-1 rounded-md transition ${
                viewMode === 'cumulative'
                  ? 'bg-blue-600 text-white font-medium shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Cumulative P&L
            </button>
            {hasStartingBalance && (
              <button
                onClick={() => setViewMode('balance')}
                className={`px-2.5 py-1 rounded-md transition ${
                  viewMode === 'balance'
                    ? 'bg-blue-600 text-white font-medium shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Balance Curve
              </button>
            )}
            <button
              onClick={() => setViewMode('drawdown')}
              className={`px-2.5 py-1 rounded-md transition ${
                viewMode === 'drawdown'
                  ? 'bg-blue-600 text-white font-medium shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Drawdown
            </button>
          </div>
        }
      />

      <div className="h-72 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="curveGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.4} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#1E2638" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="formattedTime"
              stroke="#64748B"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1E2638' }}
              dy={5}
            />
            <YAxis
              stroke="#64748B"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#1E2638' }}
              tickFormatter={(v) => formatCurrency(v, currency)}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const p = payload[0].payload as EquityPoint & { formattedTime: string };
                  return (
                    <div className="rounded-lg border border-[#1E2638] bg-[#0F1420] p-3 shadow-xl text-xs space-y-1">
                      <div className="font-semibold text-slate-200">
                        Trade #{p.index} • {p.symbol || 'Trade'}
                      </div>
                      <div className="text-[11px] text-slate-400">{p.formattedTime}</div>
                      <div className="pt-1 border-t border-[#1E2638] space-y-0.5 font-mono">
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Trade P&L:</span>
                          <span
                            className={
                              p.trade_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {formatCurrency(p.trade_pnl, currency, true)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Cumulative P&L:</span>
                          <span
                            className={
                              p.cumulative_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {formatCurrency(p.cumulative_pnl, currency, true)}
                          </span>
                        </div>
                        {p.balance !== null && (
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Account Balance:</span>
                            <span className="text-slate-100 font-semibold">
                              {formatCurrency(p.balance, currency)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Drawdown:</span>
                          <span className="text-rose-400 font-semibold">
                            {formatCurrency(p.drawdown, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <ReferenceLine y={0} stroke="#475569" strokeDasharray="2 2" />
            <Area
              type="monotone"
              dataKey={activeKey}
              stroke={strokeColor}
              strokeWidth={2}
              fill="url(#curveGradient)"
              fillOpacity={1}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
};
