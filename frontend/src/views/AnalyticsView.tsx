import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { analyticsApi } from '../api/analyticsApi';
import { BreakdownExplorer } from '../components/analytics/BreakdownExplorer';
import { FaceOff } from '../components/analytics/FaceOff';
import { Scorecard } from '../components/analytics/Scorecard';
import { StrategyBreakdownSection } from '../components/analytics/StrategyBreakdownSection';
import { NoMatches, SharedFilterBar } from '../components/filters/SharedFilterBar';
import { keepBook, useScope } from '../components/filters/useScope';
import { HabitsPanel } from '../components/habits/HabitsPanel';
import { DistributionChart } from '../components/dashboard/DistributionChart';
import { PerformanceCalendar } from '../components/dashboard/PerformanceCalendar';
import { NoAccountState } from '../components/ui/EmptyState';
import { Tabs } from '../components/ui/Tabs';
import type { BreakdownItem } from '../types/analytics';
import type { LedgerFilter, ResultFilterValue } from '../types/trade';

interface AnalyticsViewProps {
  onNavigate?: (destination: string) => void;
  onOpenTrades: (filter: LedgerFilter) => void;
}

/** Panels that compare one kind of group. */
const BREAKDOWNS = {
  result: { label: 'Exits', title: 'How trades ended', segment: 'Exit' },
  symbol: { label: 'Symbols', title: 'Symbols', segment: 'Symbol' },
  direction: { label: 'Long or short', title: 'Long against short', segment: 'Side' },
  day_of_week: { label: 'Weekdays', title: 'Weekdays', segment: 'Weekday' },
  session: { label: 'Sessions', title: 'Market sessions', segment: 'Session' },
  duration: { label: 'Holding time', title: 'Holding time', segment: 'Held for' },
} as const;

type BreakdownId = keyof typeof BREAKDOWNS;
type PanelId = 'scorecard' | 'habits' | 'strategies' | 'distribution' | 'calendar' | BreakdownId;

const isBreakdown = (panel: PanelId): panel is BreakdownId => panel in BREAKDOWNS;

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const LABELS: Record<string, string> = {
  TP: 'TP',
  SL: 'SL',
  TRAILING_SL: 'Trailing SL',
  MANUAL_CLOSE: 'Manual close',
  UNCLASSIFIED: 'Unclassified',
  BUY: 'Long',
  SELL: 'Short',
};

const isUnknown = (item: BreakdownItem) => /^(unspecified|n\/a|manual$)/i.test(item.key);

interface BreakdownPanelProps {
  accountId: string;
  dimension: BreakdownId;
  onOpenTrades: (filter: LedgerFilter) => void;
}

const BreakdownPanel = ({ accountId, dimension, onOpenTrades }: BreakdownPanelProps) => {
  const scope = useScope(accountId);
  const { data = [], isLoading } = useQuery({
    queryKey: ['analytics', 'breakdowns', accountId, dimension, ...scope.key],
    queryFn: () => analyticsApi.getBreakdowns(accountId, dimension, scope.params),
    placeholderData: keepBook(accountId),
  });
  const { title, segment } = BREAKDOWNS[dimension];
  const items = data.map((item) => ({
    ...item,
    label: isUnknown(item) ? 'Not recorded' : (LABELS[item.key] ?? item.label),
  }));

  if (dimension === 'direction') {
    const long = items.find((item) => item.key === 'BUY');
    const short = items.find((item) => item.key === 'SELL');
    if (long && short) {
      return <FaceOff long={long} short={short} onOpenTrades={(side) => onOpenTrades({ trade_type: side })} />;
    }
  }

  const openTrades = (item: BreakdownItem) => {
    if (isUnknown(item)) return undefined;
    if (dimension === 'result') return () => onOpenTrades({ result: item.key as ResultFilterValue });
    if (dimension === 'symbol') return () => onOpenTrades({ symbol: item.key });
    if (dimension === 'direction') return () => onOpenTrades({ trade_type: item.key as 'BUY' | 'SELL' });
    return undefined;
  };

  return (
    <BreakdownExplorer
      title={title}
      segmentLabel={segment}
      items={
        dimension === 'day_of_week'
          ? [...items].sort((a, b) => WEEK.indexOf(a.key) - WEEK.indexOf(b.key))
          : items
      }
      isLoading={isLoading}
      layout={dimension === 'day_of_week' ? 'columns' : 'ranked'}
      openTrades={openTrades}
    />
  );
};

export const AnalyticsView = ({ onNavigate, onOpenTrades }: AnalyticsViewProps) => {
  const { selectedAccountId } = useAccountStore();
  const [picked, setPicked] = useState<PanelId>('scorecard');

  const scope = useScope(selectedAccountId);

  const { data: summary, isLoading: isSummaryLoading } = useQuery({
    queryKey: ['analytics', 'summary', selectedAccountId, ...scope.key],
    queryFn: () => (selectedAccountId ? analyticsApi.getSummary(selectedAccountId, scope.params) : null),
    placeholderData: keepBook(selectedAccountId),
    enabled: !!selectedAccountId,
  });

  // Shares the dashboard's equity query.
  const { data: equity } = useQuery({
    queryKey: ['analytics', 'equity-curve', selectedAccountId, ...scope.key],
    queryFn: () => analyticsApi.getEquityCurve(selectedAccountId!, scope.params),
    placeholderData: keepBook(selectedAccountId),
    enabled: !!selectedAccountId,
  });

  // Which tabs exist depends on the whole book, so a filter never makes one vanish.
  const { data: book } = useQuery({
    queryKey: ['analytics', 'summary', selectedAccountId],
    queryFn: () => analyticsApi.getSummary(selectedAccountId!),
    enabled: !!selectedAccountId,
  });
  const { data: sessions } = useQuery({
    queryKey: ['analytics', 'breakdowns', selectedAccountId, 'session'],
    queryFn: () => analyticsApi.getBreakdowns(selectedAccountId!, 'session'),
    enabled: !!selectedAccountId,
  });

  if (!selectedAccountId) {
    return <NoAccountState description="Analytics compare the trades inside one book." />;
  }

  const hasDuration = (book?.avg_duration_seconds ?? 0) > 0;
  const hasSessions = !!sessions?.some((item) => !isUnknown(item));
  const panels: Array<{ id: PanelId; label: string }> = [
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'habits', label: 'Habits' },
    { id: 'strategies', label: 'Strategies' },
    ...(Object.keys(BREAKDOWNS) as BreakdownId[])
      // Trades typed by hand have no open time, so these two would hold a single row.
      .filter((id) => (id === 'duration' ? hasDuration : id === 'session' ? hasSessions : true))
      .map((id) => ({ id, label: BREAKDOWNS[id].label })),
    { id: 'distribution', label: 'Win and loss sizes' },
    { id: 'calendar', label: 'Calendar' },
  ];
  const panel = panels.some((option) => option.id === picked) ? picked : 'scorecard';

  return (
    <div className="page">
      <SharedFilterBar accountId={selectedAccountId} title="Analytics" />
      <Tabs label="Analytics view" options={panels} value={panel} onChange={setPicked} />

      {scope.isFiltered && summary?.total_trades === 0 ? (
        <NoMatches accountId={selectedAccountId} />
      ) : (
      <div key={panel} className="panel enter-rise">
        {panel === 'scorecard' && (
          <Scorecard
            summary={summary || null}
            isLoading={isSummaryLoading}
            recent={equity?.slice(-40).map((point) => point.trade_pnl)}
          />
        )}
        {panel === 'habits' && (
          <HabitsPanel
            key={selectedAccountId}
            accountId={selectedAccountId}
            onOpenTrades={onOpenTrades}
            onManage={onNavigate ? () => onNavigate('tags') : undefined}
          />
        )}
        {panel === 'strategies' && (
          <StrategyBreakdownSection
            accountId={selectedAccountId}
            onManageTags={onNavigate ? () => onNavigate('tags') : undefined}
            onOpenTrades={onOpenTrades}
          />
        )}
        {panel === 'distribution' && (
          <DistributionChart
            accountId={selectedAccountId}
            averageWin={summary?.avg_win}
            averageLoss={summary?.avg_loss}
          />
        )}
        {panel === 'calendar' && (
          <PerformanceCalendar
            accountId={selectedAccountId}
            onSelectDay={(day) => onOpenTrades({ day })}
          />
        )}
        {isBreakdown(panel) && (
          <BreakdownPanel accountId={selectedAccountId} dimension={panel} onOpenTrades={onOpenTrades} />
        )}
      </div>
      )}
    </div>
  );
};
