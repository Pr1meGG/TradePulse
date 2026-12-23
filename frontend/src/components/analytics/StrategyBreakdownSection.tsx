import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import { keepBook, useScope } from '../filters/useScope';
import type { LedgerFilter } from '../../types/trade';
import { Button } from '../ui/Button';
import { BreakdownExplorer } from './BreakdownExplorer';

interface StrategyBreakdownSectionProps {
  accountId: string;
  currency?: string;
  onManageTags?: () => void;
  onOpenTrades?: (filter: LedgerFilter) => void;
}

export function StrategyBreakdownSection({
  accountId,
  onManageTags,
  onOpenTrades,
}: StrategyBreakdownSectionProps) {
  const scope = useScope(accountId);
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['analytics', 'breakdowns', accountId, 'strategy', ...scope.key],
    queryFn: () => analyticsApi.getBreakdowns(accountId, 'strategy', scope.params),
    placeholderData: keepBook(accountId),
    enabled: !!accountId,
  });

  return (
    <BreakdownExplorer
      title="Strategies"
      segmentLabel="Strategy"
      items={items}
      isLoading={isLoading}
      emptyText="Choose a strategy when you log a trade and it will be compared here."
      openTrades={
        onOpenTrades &&
        ((item) => (/unspecified/i.test(item.key) ? undefined : () => onOpenTrades({ strategy: item.label })))
      }
      action={
        onManageTags && (
          <Button variant="outline" size="sm" onClick={onManageTags}>
            Manage tags in Settings
          </Button>
        )
      }
    />
  );
}
