import React from 'react';
import type { BreakdownItem } from '../../types/analytics';
import { DivergingBar, Pnl } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { formatNumber, formatPercent } from '../../utils/formatters';

interface BreakdownTableProps {
  items: BreakdownItem[];
  segmentLabel: string;
  isLoading?: boolean;
  emptyText?: string;
}

const head = 'whitespace-nowrap px-3 py-2 text-right font-medium';
const cell = 'num px-3 py-3 text-right whitespace-nowrap';

/** One breakdown, whatever it is grouped by. */
export const BreakdownTable: React.FC<BreakdownTableProps> = ({
  items,
  segmentLabel,
  isLoading = false,
  emptyText = 'Nothing to compare yet.',
}) => {
  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-8 w-full" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return <p className="py-10 text-center text-sm text-muted">{emptyText}</p>;
  }

  const max = Math.max(...items.map((item) => Math.abs(item.net_pnl)));

  return (
    <div className="panel-body -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-surface">
          <tr className="text-xs text-muted shadow-[inset_0_-1px_var(--rule-strong)]">
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              {segmentLabel}
            </th>
            <th scope="col" className={head}>
              Net P&amp;L
            </th>
            <td className="hidden w-[26%] md:table-cell" />
            <th scope="col" className={head}>
              Trades
            </th>
            <th scope="col" className={head}>
              Won / lost
            </th>
            <th scope="col" className={head}>
              Win rate
            </th>
            <th scope="col" className={head}>
              Profit factor
            </th>
            <th scope="col" className={`${head} pr-0`}>
              Average
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {items.map((item) => (
            <tr key={item.key} className="hover:bg-sunken">
              <th
                scope="row"
                className="max-w-56 truncate py-3 pr-3 text-left font-semibold text-ink"
                title={item.label}
              >
                {item.label}
              </th>
              <td className={cell}>
                <Pnl value={item.net_pnl} className="font-semibold" />
              </td>
              <td className="hidden px-3 md:table-cell">
                <DivergingBar value={item.net_pnl} max={max} />
              </td>
              <td className={cell}>{item.total_trades}</td>
              <td className={cell}>
                {item.winning_trades} / {item.losing_trades}
              </td>
              <td className={cell}>{formatPercent(item.win_rate, 1)}</td>
              <td className={cell}>
                {item.profit_factor !== null ? formatNumber(item.profit_factor, 2) : '—'}
              </td>
              <td className={`${cell} pr-0`}>
                <Pnl value={item.avg_trade} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
