import type { CSSProperties } from 'react';
import type { AnalyticsSummary } from '../../types/analytics';
import type { ResultFilterValue } from '../../types/trade';
import SpotlightCard from '../reactbits/SpotlightCard';
import { formatNumber } from '../../utils/formatters';

interface ResultsCardProps {
  summary: AnalyticsSummary;
  onSelectResult?: (result: ResultFilterValue) => void;
}

const RESULTS: ReadonlyArray<{ key: ResultFilterValue; label: string; color: string }> = [
  { key: 'TP', label: 'TP', color: 'var(--gain)' },
  { key: 'SL', label: 'SL', color: 'var(--loss)' },
  { key: 'TRAILING_SL', label: 'Trailing SL', color: 'var(--mark)' },
  { key: 'MANUAL_CLOSE', label: 'Manual close', color: 'var(--slate)' },
  { key: 'UNCLASSIFIED', label: 'Unclassified', color: 'var(--rule-strong)' },
];

const SURFACE = {
  '--spotlight-card-surface': 'var(--surface)',
  '--spotlight-card-border': 'var(--rule)',
  '--spotlight-card-shadow': 'var(--card-shadow)',
} as CSSProperties;

/** How trades ended, as one bar. Each result opens its own trades. */
export function ResultsCard({ summary, onSelectResult }: ResultsCardProps) {
  const counts = summary.exit_result_counts ?? summary.result_breakdown ?? {};
  const rows = RESULTS.map((result) => ({
    ...result,
    count:
      counts[result.key] ??
      (result.key === 'TRAILING_SL' ? (summary.trailing_sl_trades ?? 0) : 0),
  })).filter((row) => row.key !== 'UNCLASSIFIED' || row.count > 0);

  return (
    <SpotlightCard
      className="rounded-xl! p-0! flex min-w-0 flex-col justify-between"
      style={SURFACE}
      spotlightColor="var(--mark)"
      intensity={0.14}
      borderGlow={0.6}
      spotlightSize={260}
      proximity={0}
      flare={false}
    >
      <div className="px-5 pt-4">
        <h2 className="text-sm text-muted">How trades ended</h2>
        <div className="mt-3 flex h-2.5 gap-[3px]" aria-hidden="true">
          {rows
            .filter((row) => row.count > 0)
            .map((row) => (
              <span
                key={row.key}
                className="grow-x min-w-2 origin-left rounded-full"
                style={{ flex: `${row.count} 1 0`, background: row.color }}
              />
            ))}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-1 px-3 pb-2 pt-1.5">
        {rows.map((row) => (
          <li key={row.key} className="min-w-[46%] flex-1 sm:min-w-0 sm:flex-auto">
            <button
              type="button"
              disabled={!onSelectResult || row.count === 0}
              aria-label={`${row.label}, ${row.count} ${row.count === 1 ? 'trade' : 'trades'}`}
              onClick={() => onSelectResult?.(row.key)}
              className="flex min-h-11 w-full items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-left text-sm text-ink-2 transition-colors enabled:hover:bg-hover"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: row.color }}
                aria-hidden="true"
              />
              {row.label}
              <span className="num text-lg font-semibold text-ink">{formatNumber(row.count, 0)}</span>
            </button>
          </li>
        ))}
      </ul>
    </SpotlightCard>
  );
}
