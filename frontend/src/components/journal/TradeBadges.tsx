import React from 'react';
import { ArrowDownRight, ArrowUpRight, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';
import { Badge } from '../ui/Badge';
import type { Trade } from '../../types/trade';

export const SideBadge: React.FC<{ tradeType: Trade['trade_type'] }> = ({ tradeType }) => {
  if (tradeType === 'BUY') {
    return (
      <Badge variant="blue" size="sm">
        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        <span>BUY</span>
      </Badge>
    );
  }
  if (tradeType === 'SELL') {
    return (
      <Badge variant="purple" size="sm">
        <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
        <span>SELL</span>
      </Badge>
    );
  }
  return <span className="text-slate-500 font-mono">—</span>;
};

export const ResultBadge: React.FC<{ result: string | null | undefined }> = ({ result }) => {
  if (result === 'TP') {
    return (
      <Badge variant="emerald" size="sm">
        <TrendingUp className="w-3 h-3" aria-hidden="true" />
        <span>TP</span>
      </Badge>
    );
  }
  if (result === 'SL') {
    return (
      <Badge variant="rose" size="sm">
        <TrendingDown className="w-3 h-3" aria-hidden="true" />
        <span>SL</span>
      </Badge>
    );
  }
  if (result === 'TRAILING_SL') {
    return (
      <Badge variant="amber" size="sm">
        <ShieldAlert className="w-3 h-3" aria-hidden="true" />
        <span>Trailing SL</span>
      </Badge>
    );
  }
  if (result === 'MANUAL_CLOSE') {
    return (
      <Badge variant="outline" size="sm">
        <span>Manual close</span>
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" size="sm">
      <span>Unclassified</span>
    </Badge>
  );
};

export const StrategyChip: React.FC<{ strategy: string | null | undefined }> = ({ strategy }) => {
  const cleaned = strategy?.trim();
  if (!cleaned) {
    return <span className="text-slate-500 font-mono">—</span>;
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-slate-800/80 text-slate-200 border border-slate-700/80 whitespace-nowrap">
      {cleaned}
    </span>
  );
};
