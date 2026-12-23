import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tagsApi } from '../../api/tagsApi';
import { useToastStore } from '../../stores/useToastStore';
import type { HabitItem } from '../../types/analytics';
import { formatDay, oneLine } from '../../utils/formatters';
import { extractApiErrorMessage } from '../journal/manualTradeHelpers';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Pnl } from '../ui/Pnl';

/** Trades whose notes name a habit. He checks them before any are counted. */
export function MentionsModal({
  accountId,
  habit,
  onClose,
}: {
  accountId: string;
  habit: HabitItem;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const addToast = useToastStore((state) => state.addToast);
  const [skipped, setSkipped] = useState<string[]>([]);
  const chosen = habit.mentions.filter((mention) => !skipped.includes(mention.trade_id));

  const tagTrades = useMutation({
    mutationFn: () => tagsApi.addToTrades(habit.tag_id, chosen.map((m) => m.trade_id), accountId),
    onSuccess: (added) => {
      for (const key of ['trades', 'trade', 'analytics']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      addToast({ title: `${added} ${added === 1 ? 'trade' : 'trades'} counted as ${habit.name}`, type: 'success' });
      onClose();
    },
    onError: (error) =>
      addToast({
        title: 'Trades not tagged',
        description: extractApiErrorMessage(error, 'Try again.'),
        type: 'error',
      }),
  });

  return (
    <Modal isOpen onClose={onClose} title={`Notes that mention ${habit.name}`} size="lg" dismissDisabled={tagTrades.isPending}>
      <p className="text-sm text-muted">Untick any that were not really {habit.name}.</p>
      <ul className="mt-3 max-h-[45vh] divide-y divide-rule overflow-y-auto [scrollbar-width:thin]">
        {habit.mentions.map((mention) => (
          <li key={mention.trade_id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={!skipped.includes(mention.trade_id)}
                onChange={(event) =>
                  setSkipped((current) =>
                    event.target.checked
                      ? current.filter((id) => id !== mention.trade_id)
                      : [...current, mention.trade_id]
                  )
                }
                className="size-5 shrink-0 accent-accent"
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-ink">{oneLine(mention.note)}</span>
                <span className="num text-xs text-muted">{formatDay(mention.close_time, true)}</span>
              </span>
              <Pnl value={mention.net_pnl} className="font-semibold" />
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={tagTrades.isPending}>
          Cancel
        </Button>
        <Button
          variant="primary"
          onClick={() => tagTrades.mutate()}
          disabled={chosen.length === 0}
          isLoading={tagTrades.isPending}
        >
          Count {chosen.length} {chosen.length === 1 ? 'trade' : 'trades'}
        </Button>
      </div>
    </Modal>
  );
}
