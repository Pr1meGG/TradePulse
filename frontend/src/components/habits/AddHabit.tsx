import { useId, useState, type KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';
import type { Tag } from '../../types/trade';
import { Button } from '../ui/Button';
import { isHabit, MORE_HABITS, STARTER_HABITS, useAccountTags, useCreateHabits } from './habits';

interface AddHabitProps {
  accountId: string | null;
  /** Gets the new habit, or the one that already has this name. */
  onAdded: (habit: Tag) => void;
  disabled?: boolean;
}

/** A button that turns into a name box. It sits inside other forms, so it is not a form itself. */
export function AddHabit({ accountId, onAdded, disabled }: AddHabitProps) {
  const listId = useId();
  const [name, setName] = useState<string | null>(null);
  const { data: tags = [] } = useAccountTags(accountId);
  const createHabits = useCreateHabits(accountId);
  const suggestions = [...STARTER_HABITS.map((habit) => habit.name), ...MORE_HABITS].filter(
    (suggestion) => !tags.some((tag) => tag.name.toLowerCase() === suggestion.toLowerCase())
  );

  const add = () => {
    const wanted = name?.trim();
    if (!wanted || createHabits.isPending) return;
    const same = (other: { name: string }) => other.name.toLowerCase() === wanted.toLowerCase();
    const done = (habit: Tag) => {
      setName(null);
      onAdded(habit);
    };
    const existing = tags.find((tag) => isHabit(tag) && same(tag));
    if (existing) return done(existing);
    // Its own name finds it in notes. More words can be added under Edit habits.
    const habit = STARTER_HABITS.find(same) ?? { name: wanted, words: wanted.replace(/,/g, ' ').toLowerCase() };
    createHabits.mutate([habit], { onSuccess: ([created]) => done(created) });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    // Neither key may reach the trade form or the window around it.
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') add();
    else setName(null);
  };

  if (name === null) {
    return (
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => setName('')}
        leftIcon={<Plus className="size-4" aria-hidden="true" />}
      >
        Add habit
      </Button>
    );
  }
  return (
    <div className="flex w-full max-w-sm items-center sm:w-auto gap-2">
      <input
        type="text"
        autoFocus
        aria-label="New habit"
        placeholder="e.g. Late entry"
        maxLength={50}
        list={listId}
        value={name}
        disabled={createHabits.isPending}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={onKeyDown}
        className="field h-10 min-w-0 flex-1 py-0"
      />
      <datalist id={listId}>
        {suggestions.map((suggestion) => (
          <option key={suggestion} value={suggestion} />
        ))}
      </datalist>
      <Button type="button" variant="primary" disabled={!name.trim()} isLoading={createHabits.isPending} onClick={add}>
        Add
      </Button>
      <Button type="button" variant="ghost" disabled={createHabits.isPending} onClick={() => setName(null)}>
        Cancel
      </Button>
    </div>
  );
}
