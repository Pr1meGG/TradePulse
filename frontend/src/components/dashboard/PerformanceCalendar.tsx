import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import type { CalendarDayStats } from '../../types/analytics';
import { Card, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { formatCurrency } from '../../utils/formatters';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';

interface PerformanceCalendarProps {
  accountId: string;
  currency?: string;
  onSelectDay?: (date: string) => void;
}

export const PerformanceCalendar: React.FC<PerformanceCalendarProps> = ({
  accountId,
  currency = 'INR',
  onSelectDay,
}) => {
  const now = new Date();
  const [currentYear, setCurrentYear] = useState<number>(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(now.getMonth() + 1);

  const { data: days = [] } = useQuery({
    queryKey: ['analytics', 'calendar', accountId, currentYear, currentMonth],
    queryFn: () => analyticsApi.getCalendar(accountId, currentYear, currentMonth),
    enabled: !!accountId,
  });

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  // Map days by date key
  const dayMap = new Map<string, CalendarDayStats>();
  days.forEach((d) => dayMap.set(d.date, d));

  // Build calendar matrix
  const firstDayIndex = new Date(currentYear, currentMonth - 1, 1).getDay(); // 0 is Sunday
  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();

  const totalMonthlyPnl = days.reduce((sum, d) => sum + d.net_pnl, 0);
  const totalMonthlyTrades = days.reduce((sum, d) => sum + d.total_trades, 0);
  const winningDays = days.filter((d) => d.net_pnl > 0).length;
  const losingDays = days.filter((d) => d.net_pnl < 0).length;

  return (
    <Card>
      <CardHeader
        title="Performance Calendar"
        subtitle="Daily realized P&L and trade distribution"
        icon={<CalendarIcon className="w-4 h-4" />}
        className="flex-wrap"
        action={
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-xs font-semibold text-slate-100 min-w-[96px] text-center font-mono">
              {monthNames[currentMonth - 1]} {currentYear}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleNextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        }
      />

      {/* Monthly Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0A0E17] border border-[#1E2638] text-xs mb-3 font-mono">
        <div className="flex items-center gap-3">
          <span className="text-slate-400">Monthly Net P&L:</span>
          <span
            className={`font-bold ${
              totalMonthlyPnl > 0
                ? 'text-emerald-400'
                : totalMonthlyPnl < 0
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          >
            {formatCurrency(totalMonthlyPnl, currency, true)}
          </span>
        </div>
        <div className="flex items-center gap-4 text-slate-400">
          <span>
            Trades: <strong className="text-slate-200">{totalMonthlyTrades}</strong>
          </span>
          <span>
            Win Days: <strong className="text-emerald-400">{winningDays}</strong>
          </span>
          <span>
            Loss Days: <strong className="text-rose-400">{losingDays}</strong>
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1 text-center text-xs mb-1 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
        <div>Sun</div>
        <div>Mon</div>
        <div>Tue</div>
        <div>Wed</div>
        <div>Thu</div>
        <div>Fri</div>
        <div>Sat</div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {/* Empty padding cells for start of month */}
        {Array.from({ length: firstDayIndex }).map((_, i) => (
          <div
            key={`empty-${i}`}
            className="h-12 sm:h-16 rounded-lg bg-[#0A0E17]/40 border border-transparent"
          />
        ))}

        {/* Days of month */}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const dayNum = i + 1;
          const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(
            dayNum
          ).padStart(2, '0')}`;
          const dayData = dayMap.get(dateStr);

          const hasTrades = dayData && dayData.total_trades > 0;
          const isWin = hasTrades && dayData.net_pnl > 0;
          const isLoss = hasTrades && dayData.net_pnl < 0;

          let cellStyle = 'bg-[#0A0E17] border-[#1E2638] text-slate-400';
          if (isWin) {
            cellStyle = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20';
          } else if (isLoss) {
            cellStyle = 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20';
          } else if (hasTrades) {
            cellStyle = 'bg-slate-800/40 border-slate-700 text-slate-300';
          }

          return (
            <div
              key={dateStr}
              onClick={() => hasTrades && onSelectDay?.(dateStr)}
              className={`h-12 sm:h-16 min-w-0 rounded-lg border p-1 sm:p-1.5 flex flex-col justify-between text-left transition ${
                hasTrades ? 'cursor-pointer' : ''
              } ${cellStyle}`}
              title={
                hasTrades
                  ? `${dateStr}: ${dayData.total_trades} trades (${dayData.winning_trades}W / ${dayData.losing_trades}L), Net P&L: ${formatCurrency(dayData.net_pnl, currency, true)}`
                  : dateStr
              }
            >
              <div className="flex justify-between items-start">
                <span className="text-[11px] font-semibold font-mono text-slate-300">
                  {dayNum}
                </span>
                {hasTrades && (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-[#161D2E] text-slate-300 font-mono">
                    {dayData.total_trades}t
                  </span>
                )}
              </div>

              {hasTrades ? (
                <div
                  className={`text-[9px] sm:text-[11px] font-bold font-mono truncate ${
                    isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-300'
                  }`}
                >
                  {formatCurrency(dayData.net_pnl, currency, true)}
                </div>
              ) : (
                <div className="text-[10px] text-slate-600">—</div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
};
