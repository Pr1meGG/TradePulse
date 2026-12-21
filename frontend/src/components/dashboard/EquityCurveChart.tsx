import React from 'react';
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
}

const formatAxisInr = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  data,
  currency = 'INR',
}) => {
  if (!data || data.length === 0) {
    return (
      <Card className="p-4 sm:p-5">
        <CardHeader
          title="Cumulative P&L & Drawdown"
          subtitle="Chronological trade-by-trade cumulative P&L and drawdown"
          icon={<LineChartIcon className="w-4 h-4 text-blue-400" />}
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

  const pnlPositive = chartData[chartData.length - 1]?.cumulative_pnl >= 0;
  const pnlColor = pnlPositive ? '#10B981' : '#EF4444';

  const renderTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: EquityPoint & { formattedTime: string } }>;
  }) => {
    const p = payload?.[0]?.payload;
    if (!active || !p) return null;
    return (
      <div className="rounded-lg border border-[#1E2638] bg-[#0F1420] p-3 shadow-xl text-xs space-y-1">
        <div className="font-semibold text-slate-200">
          Trade #{p.index} • {p.symbol || 'Trade'}
        </div>
        <div className="text-[11px] text-slate-400">{p.formattedTime}</div>
        <div className="pt-1 border-t border-[#1E2638] space-y-0.5 font-mono">
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Trade P&amp;L:</span>
            <span className={p.trade_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {formatCurrency(p.trade_pnl, currency, true)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Cumulative P&amp;L:</span>
            <span className={p.cumulative_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {formatCurrency(p.cumulative_pnl, currency, true)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Drawdown:</span>
            <span className="text-rose-400 font-semibold">
              {formatCurrency(p.drawdown, currency)}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Card className="p-4 sm:p-5">
      <CardHeader
        title="Cumulative P&L & Drawdown"
        subtitle="Chronological trade-by-trade realized progression (no starting capital assumed)"
        icon={<LineChartIcon className="w-4 h-4 text-blue-400" />}
        className="mb-3 flex-wrap"
      />

      <div className="space-y-3 min-w-0">
        {/* Cumulative P&L */}
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between px-1 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">Cumulative P&amp;L</span>
            <span className={`font-mono font-semibold ${pnlPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
              {formatCurrency(chartData[chartData.length - 1]?.cumulative_pnl, currency, true)}
            </span>
          </div>
          <div className="h-56 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                syncId="pnl-drawdown"
                margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="cumPnlGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={pnlColor} stopOpacity={0.38} />
                    <stop offset="95%" stopColor={pnlColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1E2638" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="formattedTime"
                  stroke="#64748B"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#1E2638' }}
                  hide
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#1E2638' }}
                  width={68}
                  tickFormatter={formatAxisInr}
                />
                <Tooltip content={renderTooltip} />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="2 2" />
                <Area
                  type="monotone"
                  dataKey="cumulative_pnl"
                  stroke={pnlColor}
                  strokeWidth={2}
                  fill="url(#cumPnlGradient)"
                  fillOpacity={1}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Drawdown */}
        <div className="min-w-0 border-t border-[#1E2638] pt-2">
          <div className="mb-1 flex items-center justify-between px-1 text-[11px] text-slate-400">
            <span className="font-semibold text-rose-300">Drawdown</span>
            <span className="font-mono text-[10px] text-slate-500">From peak cumulative P&amp;L</span>
          </div>
          <div className="h-28 sm:h-32 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                syncId="pnl-drawdown"
                margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="drawdownGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.05} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0.35} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1E2638" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="formattedTime"
                  stroke="#64748B"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#1E2638' }}
                  minTickGap={24}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#1E2638' }}
                  width={68}
                  tickFormatter={formatAxisInr}
                />
                <Tooltip content={renderTooltip} />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="2 2" />
                <Area
                  type="monotone"
                  dataKey="drawdown"
                  stroke="#EF4444"
                  strokeWidth={1.75}
                  fill="url(#drawdownGradient)"
                  fillOpacity={1}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </Card>
  );
};
