import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { tradesApi } from '../../api/tradesApi';
import type { Trade } from '../../types/trade';
import { Card, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { formatCurrency, formatDateTime, formatDuration } from '../../utils/formatters';
import { BookOpen, ExternalLink } from 'lucide-react';
import { ResultBadge, SideBadge, StrategyChip } from '../journal/TradeBadges';

interface RecentTradesTableProps {
  accountId: string;
  currency?: string;
  onSelectTrade: (tradeId: string) => void;
  onViewAllTrades: () => void;
}

export const RecentTradesTable: React.FC<RecentTradesTableProps> = ({
  accountId,
  currency = 'INR',
  onSelectTrade,
  onViewAllTrades,
}) => {
  const { data, isLoading } = useQuery({
    queryKey: ['trades', 'recent', accountId],
    queryFn: () =>
      tradesApi.getTrades({
        account_id: accountId,
        page: 1,
        page_size: 8,
        sort_by: 'close_time',
        sort_order: 'desc',
      }),
    enabled: !!accountId,
  });

  const trades = data?.trades || [];

  return (
    <Card>
      <CardHeader
        title="Recent Trades"
        subtitle="Latest closed execution records"
        icon={<BookOpen className="w-4 h-4" />}
        action={
          <Button variant="ghost" size="sm" onClick={onViewAllTrades}>
            <span>View All</span>
            <ExternalLink className="w-3.5 h-3.5 ml-1" />
          </Button>
        }
      />

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading recent trades...</div>
      ) : trades.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No trades logged in this account.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3">Ticket</th>
                <th className="py-2.5 px-3">Symbol</th>
                <th className="py-2.5 px-3">Side</th>
                <th className="py-2.5 px-3">Result</th>
                <th className="py-2.5 px-3">Strategy</th>
                <th className="py-2.5 px-3 text-right">Lots</th>
                <th className="py-2.5 px-3">Close Time</th>
                <th className="py-2.5 px-3 text-right">Duration</th>
                <th className="py-2.5 px-3 text-right">Net P&L</th>
                <th className="py-2.5 px-3">Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2638]/60 font-mono">
              {trades.map((trade: Trade) => {
                const isWin = trade.net_pnl > 0;
                const isLoss = trade.net_pnl < 0;

                return (
                  <tr
                    key={trade.id}
                    onClick={() => onSelectTrade(trade.id)}
                    className="hover:bg-[#161D2E] transition cursor-pointer text-slate-300"
                  >
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                      {trade.ticket}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-100 font-sans">
                      {trade.symbol || <span className="text-slate-500 font-mono">—</span>}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <SideBadge tradeType={trade.trade_type} />
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <ResultBadge result={trade.result} />
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <StrategyChip strategy={trade.strategy} />
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-200">
                      {trade.quantity !== null && trade.quantity !== undefined
                        ? trade.quantity
                        : <span className="text-slate-500">—</span>}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 text-[11px] font-sans">
                      {formatDateTime(trade.close_time)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400 text-[11px]">
                      {formatDuration(trade.duration_seconds)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    >
                      {formatCurrency(trade.net_pnl, currency, true)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1 flex-wrap">
                        {trade.tags?.slice(0, 2).map((tag) => (
                          <span
                            key={tag.id}
                            className="px-1.5 py-0.2 rounded text-[10px] border border-slate-700 font-sans"
                            style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                          >
                            {tag.name}
                          </span>
                        ))}
                      </div>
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
