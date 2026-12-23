import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { HabitIcon } from '../habits/HabitIcon';
import { Badge } from '../ui/Badge';
import type { Tag, Trade } from '../../types/trade';

export const Blank: React.FC = () => <span className="text-muted">—</span>;

/** Side is a direction, not an outcome, so it stays out of green and red. */
export const SideBadge: React.FC<{ tradeType: Trade['trade_type'] }> = ({ tradeType }) => {
  if (tradeType !== 'BUY' && tradeType !== 'SELL') return <Blank />;
  const Icon = tradeType === 'BUY' ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap align-middle text-sm font-medium text-ink-2">
      <Icon className="size-4 text-muted" aria-hidden="true" />
      <span>{tradeType}</span>
    </span>
  );
};

export const ResultBadge: React.FC<{ result: string | null | undefined }> = ({ result }) => {
  if (result === 'TP') return <Badge variant="gain">TP</Badge>;
  if (result === 'SL') return <Badge variant="loss">SL</Badge>;
  if (result === 'TRAILING_SL') return <Badge variant="info">Trailing SL</Badge>;
  if (result === 'MANUAL_CLOSE') return <Badge variant="outline">Manual close</Badge>;
  return <Badge>Unclassified</Badge>;
};

export const StrategyChip: React.FC<{ strategy: string | null | undefined }> = ({ strategy }) => {
  const cleaned = strategy?.trim();
  if (!cleaned) return <Blank />;
  return <span className="whitespace-nowrap text-sm text-ink">{cleaned}</span>;
};

export const TagChip: React.FC<{ tag: Tag }> = ({ tag }) => (
  <Badge variant={tag.kind === 'HABIT' ? 'warn' : 'neutral'}>
    {tag.kind === 'HABIT' ? (
      <HabitIcon name={tag.name} className="size-3.5" />
    ) : (
      <span className="size-2 rounded-full" style={{ backgroundColor: tag.color }} aria-hidden="true" />
    )}
    <span>{tag.name}</span>
  </Badge>
);
