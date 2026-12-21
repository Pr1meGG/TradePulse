import React from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Activity, Award } from 'lucide-react';
import type { KPIHUDMetrics } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { Skeleton } from '../ui/Skeleton';
import {
  formatCurrency,
  formatDuration,
  formatNumber,
  formatPercent,
} from '../../utils/formatters';

interface RadarScorecardProps {
  summary: KPIHUDMetrics | null;
  currency?: string;
  isLoading?: boolean;
}

interface RadarAxisDatum {
  metric: string;
  value: number;
  displayValue: string;
}

function clampAxis(value: number, max: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(100, (value / max) * 100);
}

export const RadarScorecard: React.FC<RadarScorecardProps> = ({
  summary,
  currency = 'INR',
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <Card className="p-4 sm:p-5">
        <CardHeader
          title="Performance Radar Scorecard"
          subtitle="Complete account-scoped metrics from backend analytics"
          icon={<Activity className="w-4 h-4 text-blue-400" />}
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Skeleton className="h-64 w-full" />
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Array.from({ length: 9 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16 w-full" />
            ))}
          </div>
        </div>
      </Card>
    );
  }

  if (!summary || summary.total_trades === 0) {
    return (
      <Card className="p-4 sm:p-5">
        <CardHeader
          title="Performance Radar Scorecard"
          subtitle="Complete account-scoped metrics from backend analytics"
          icon={<Activity className="w-4 h-4 text-blue-400" />}
        />
        <div className="py-10 text-center text-xs text-slate-500">
          Add closed trades to render your full radar scorecard.
        </div>
      </Card>
    );
  }

  // Visual chart coordinates only — tooltip displays exact unmodified backend metrics.
  const radarData: RadarAxisDatum[] = [
    {
      metric: 'Win Rate',
      value: clampAxis(summary.win_rate, 100),
      displayValue: formatPercent(summary.win_rate, 1),
    },
    {
      metric: 'Profit Factor',
      value: summary.profit_factor !== null ? clampAxis(summary.profit_factor, 3) : 0,
      displayValue: summary.profit_factor !== null ? formatNumber(summary.profit_factor, 2) : '—',
    },
    {
      metric: 'W/L Ratio',
      value: summary.win_loss_ratio !== null ? clampAxis(summary.win_loss_ratio, 3) : 0,
      displayValue: summary.win_loss_ratio !== null ? formatNumber(summary.win_loss_ratio, 2) : '—',
    },
    {
      metric: 'Win Streak',
      value: clampAxis(summary.max_win_streak, 10),
      displayValue: `${summary.max_win_streak}W`,
    },
    {
      metric: 'Expectancy',
      value: summary.expectancy > 0 ? clampAxis(summary.expectancy, Math.max(summary.avg_win, 1)) : 0,
      displayValue: formatCurrency(summary.expectancy, currency, true),
    },
    {
      metric: 'Trade Volume',
      value: clampAxis(summary.total_trades, 100),
      displayValue: `${summary.total_trades} trades`,
    },
  ];

  const hasDuration = Boolean(summary.avg_duration_seconds && summary.avg_duration_seconds > 0);
  const trailingCount =
    summary.trailing_sl_trades ??
    summary.result_breakdown?.TRAILING_SL ??
    0;

  const isProfitable = summary.net_pnl > 0;
  const isLoss = summary.net_pnl < 0;

  const cells: Array<{ label: string; value: string; tone?: string; sub?: string }> = [
    {
      label: 'Net Realized P&L',
      value: formatCurrency(summary.net_pnl, currency, true),
      tone: isProfitable ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-100',
    },
    {
      label: 'Win Rate',
      value: formatPercent(summary.win_rate, 1),
      tone: summary.win_rate >= 50 ? 'text-emerald-400' : 'text-slate-100',
      sub: `${summary.winning_trades}W / ${summary.losing_trades}L${trailingCount > 0 ? ` / ${trailingCount}TSL` : ''}${summary.breakeven_trades > 0 ? ` / ${summary.breakeven_trades}BE` : ''}`,
    },
    {
      label: 'Loss Rate',
      value: formatPercent(summary.loss_rate, 1),
      tone: 'text-rose-300',
    },
    {
      label: 'Profit Factor',
      value: summary.profit_factor !== null ? formatNumber(summary.profit_factor, 2) : '—',
      tone:
        summary.profit_factor !== null && summary.profit_factor >= 1.5
          ? 'text-emerald-400'
          : summary.profit_factor !== null && summary.profit_factor >= 1.0
          ? 'text-slate-100'
          : 'text-rose-400',
    },
    {
      label: 'Win / Loss Ratio',
      value: summary.win_loss_ratio !== null ? formatNumber(summary.win_loss_ratio, 2) : '—',
      tone: 'text-slate-100',
    },
    {
      label: 'Expectancy / Trade',
      value: formatCurrency(summary.expectancy, currency, true),
      tone: summary.expectancy > 0 ? 'text-emerald-400' : summary.expectancy < 0 ? 'text-rose-400' : 'text-slate-100',
    },
    {
      label: 'Gross Profit',
      value: formatCurrency(summary.gross_profit, currency),
      tone: 'text-emerald-400',
    },
    {
      label: 'Gross Loss',
      value: formatCurrency(summary.gross_loss, currency),
      tone: 'text-rose-400',
    },
    {
      label: 'Max Drawdown',
      value: formatCurrency(summary.max_drawdown, currency),
      tone: 'text-rose-400',
    },
    {
      label: 'Avg Win',
      value: formatCurrency(summary.avg_win, currency),
      tone: 'text-emerald-400',
    },
    {
      label: 'Avg Loss',
      value: formatCurrency(-summary.avg_loss, currency),
      tone: 'text-rose-400',
    },
    {
      label: 'Best Trade',
      value: formatCurrency(summary.best_trade, currency, true),
      tone: 'text-emerald-400',
    },
    {
      label: 'Worst Trade',
      value: formatCurrency(summary.worst_trade, currency),
      tone: 'text-rose-400',
    },
    {
      label: 'Streaks (Max)',
      value: `${summary.max_win_streak}W / ${summary.max_loss_streak}L`,
      tone: 'text-slate-100',
      sub: `Current: ${summary.current_streak > 0 ? `+${summary.current_streak}W` : summary.current_streak < 0 ? `${Math.abs(summary.current_streak)}L` : '0'}`,
    },
    {
      label: 'Closed Trades',
      value: formatNumber(summary.total_trades, 0),
      tone: 'text-slate-100',
    },
    ...(hasDuration
      ? [
          {
            label: 'Avg Hold Time',
            value: formatDuration(Math.round(summary.avg_duration_seconds)),
            tone: 'text-slate-200',
          },
        ]
      : []),
  ];

  return (
    <Card className="p-4 sm:p-5">
      <CardHeader
        title="Performance Radar Scorecard"
        subtitle="Account-scoped execution metrics directly from backend analytics"
        icon={<Award className="w-4 h-4 text-blue-400" />}
        className="mb-4 flex-wrap"
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-center">
        <div className="min-w-0 lg:col-span-5">
          <div className="h-64 sm:h-72 w-full rounded-xl border border-[#1E2638] bg-[#0A0E17] p-2">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                <PolarGrid stroke="#1E2638" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  tick={false}
                  axisLine={false}
                />
                <Radar
                  name="Scorecard"
                  dataKey="value"
                  stroke="#3B82F6"
                  fill="#3B82F6"
                  fillOpacity={0.28}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const datum = payload[0].payload as RadarAxisDatum;
                    return (
                      <div className="rounded-lg border border-[#1E2638] bg-[#0F1420] px-3 py-2 shadow-xl text-xs">
                        <div className="text-slate-400">{datum.metric}</div>
                        <div className="font-mono font-bold text-slate-100 mt-0.5">
                          {datum.displayValue}
                        </div>
                      </div>
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500 text-center">
            Visual profile scaled for radar axes; hover any axis for the exact backend metric.
          </p>
        </div>

        <div className="min-w-0 lg:col-span-7 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cells.map((cell) => (
            <div
              key={cell.label}
              className="min-w-0 rounded-lg border border-[#1E2638] bg-[#0A0E17] p-2.5 sm:p-3"
            >
              <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400 truncate">
                {cell.label}
              </span>
              <span
                className={`mt-1 block font-mono text-sm sm:text-base font-bold tabular-nums [overflow-wrap:anywhere] ${
                  cell.tone || 'text-slate-100'
                }`}
              >
                {cell.value}
              </span>
              {cell.sub && (
                <span className="mt-0.5 block font-mono text-[10px] text-slate-400 truncate">
                  {cell.sub}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
};
