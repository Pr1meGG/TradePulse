import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import type { DistributionBin } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { formatCurrency } from '../../utils/formatters';
import { BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';

interface DistributionChartProps {
  accountId: string;
  currency?: string;
}

export const DistributionChart: React.FC<DistributionChartProps> = ({
  accountId,
  currency = 'INR',
}) => {
  const { data: bins = [], isLoading } = useQuery({
    queryKey: ['analytics', 'distribution', accountId],
    queryFn: () => analyticsApi.getDistribution(accountId, 16),
    enabled: !!accountId,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader
          title="P&L Distribution"
          subtitle="Trade frequency across profit and loss buckets"
          icon={<BarChart3 className="w-4 h-4" />}
        />
        <div className="h-56 flex items-center justify-center text-xs text-slate-500">
          Loading distribution...
        </div>
      </Card>
    );
  }

  if (bins.length === 0) {
    return (
      <Card>
        <CardHeader
          title="P&L Distribution"
          subtitle="Trade frequency across profit and loss buckets"
          icon={<BarChart3 className="w-4 h-4" />}
        />
        <div className="h-56 flex items-center justify-center text-xs text-slate-500">
          No trade distribution data available.
        </div>
      </Card>
    );
  }

  const chartData = bins.map((b) => ({
    ...b,
    shortLabel: new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(b.bin_min),
  }));

  return (
    <Card>
      <CardHeader
        title="P&L Distribution"
        subtitle="Trade frequency across profit and loss buckets"
        icon={<BarChart3 className="w-4 h-4" />}
      />
      <div className="h-56 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="#1E2638" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="shortLabel"
              stroke="#64748B"
              fontSize={10}
              tickLine={false}
              axisLine={{ stroke: '#1E2638' }}
              tickFormatter={(v) => `${v}`}
            />
            <YAxis
              stroke="#64748B"
              fontSize={10}
              tickLine={false}
              axisLine={{ stroke: '#1E2638' }}
              allowDecimals={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const bin = payload[0].payload as DistributionBin;
                  return (
                    <div className="rounded-lg border border-[#1E2638] bg-[#0F1420] p-2.5 shadow-xl text-xs space-y-1">
                      <div className="font-semibold text-slate-200">
                        Bucket: {formatCurrency(bin.bin_min, currency)} to{' '}
                        {formatCurrency(bin.bin_max, currency)}
                      </div>
                      <div className="text-slate-400 font-mono">
                        Count:{' '}
                        <strong className="text-slate-100">
                          {bin.count} {bin.count === 1 ? 'trade' : 'trades'}
                        </strong>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Bar dataKey="count" radius={[3, 3, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={
                    entry.is_positive
                      ? 'rgba(16, 185, 129, 0.75)'
                      : 'rgba(239, 68, 68, 0.75)'
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
};
