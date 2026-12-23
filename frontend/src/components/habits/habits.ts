import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tagsApi } from '../../api/tagsApi';
import { useToastStore } from '../../stores/useToastStore';
import type { Tag } from '../../types/trade';
import { extractApiErrorMessage } from '../journal/manualTradeHelpers';

export const HABIT_COLOR = '#FFB547';

/** Offered until a book has a habit of its own. The words find it in notes. */
export const STARTER_HABITS = [
  { name: 'Overtrade', words: 'overtrad, over trad' },
  { name: 'FOMO', words: 'fomo, chased, chasing' },
  { name: 'Against trend', words: 'against the trend, against trend, counter trend' },
  { name: 'Moved SL', words: 'moved sl, moved my sl, moved stop, no sl' },
];

/** Names suggested when he types a habit of his own. */
export const MORE_HABITS = ['Late entry', 'Early exit', 'Revenge trade', 'Too large', 'No plan', 'Bored trade'];

export const isHabit = (tag: Tag) => tag.kind === 'HABIT';

/** True when a note names the habit. Matches from the start of a word, as the server does. */
export function mentionsHabit(note: string, words: string | null | undefined): boolean {
  const found = (words ?? '')
    .split(',')
    .map((word) => word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean);
  return found.length > 0 && new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])(?:${found.join('|')})`, 'iu').test(note);
}

export function useAccountTags(accountId: string | null) {
  return useQuery({
    queryKey: ['tags', accountId],
    queryFn: () => (accountId ? tagsApi.getTags(accountId) : []),
    enabled: !!accountId,
  });
}

export function useCreateHabits(accountId: string | null) {
  const queryClient = useQueryClient();
  const addToast = useToastStore((state) => state.addToast);
  return useMutation({
    mutationFn: async (habits: Array<{ name: string; words: string }>) => {
      if (!accountId) throw new Error('Create a trading book first.');
      const created: Tag[] = [];
      for (const habit of habits) {
        created.push(
          await tagsApi.createTag({ account_id: accountId, color: HABIT_COLOR, kind: 'HABIT', ...habit })
        );
      }
      return created;
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['tags', accountId] });
      queryClient.invalidateQueries({ queryKey: ['analytics', 'habits', accountId] });
    },
    onError: (error) =>
      addToast({
        title: 'Habit not added',
        description: extractApiErrorMessage(error, 'Try again.'),
        type: 'error',
      }),
  });
}
