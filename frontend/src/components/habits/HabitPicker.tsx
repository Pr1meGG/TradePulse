import { useId } from 'react';
import { AddHabit } from './AddHabit';
import { HabitIcon } from './HabitIcon';
import { isHabit, mentionsHabit, STARTER_HABITS, useAccountTags, useCreateHabits } from './habits';

interface HabitPickerProps {
  accountId: string | null;
  selected: string[];
  onChange: (ids: string[]) => void;
  /** Habits named in this text are pointed out, never picked on their own. */
  note?: string;
  disabled?: boolean;
}

const chip =
  'inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-[background-color,color,box-shadow,scale] duration-150 active:scale-[0.97] disabled:opacity-60';

export function HabitPicker({ accountId, selected, onChange, note = '', disabled }: HabitPickerProps) {
  const labelId = useId();
  const { data: tags = [], isSuccess } = useAccountTags(accountId);
  const createHabits = useCreateHabits(accountId);
  const habits = tags.filter(isHabit);
  const taken = new Set(tags.map((tag) => tag.name.toLowerCase()));
  const starters =
    isSuccess && habits.length === 0
      ? STARTER_HABITS.filter((habit) => !taken.has(habit.name.toLowerCase()))
      : [];
  if (!isSuccess) return null;

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  const mentioned = [...habits, ...starters].filter(
    (habit) => !('id' in habit && selected.includes(habit.id)) && mentionsHabit(note, habit.words)
  );

  return (
    <div role="group" aria-labelledby={labelId}>
      <span id={labelId} className="mb-1.5 block text-sm font-medium text-ink">
        Habits <span className="font-normal text-muted">(only if one crept in)</span>
      </span>
      <div className="flex flex-wrap gap-2">
        {habits.map((habit) => {
          const isOn = selected.includes(habit.id);
          return (
            <button
              key={habit.id}
              type="button"
              disabled={disabled}
              aria-pressed={isOn}
              onClick={() => toggle(habit.id)}
              className={`${chip} ${
                isOn
                  ? 'bg-warn text-black'
                  : `bg-fill text-ink-2 hover:bg-fill-hover ${
                      mentioned.includes(habit) ? 'shadow-[inset_0_0_0_1.5px_var(--warn)]' : 'ring-panel'
                    }`
              }`}
            >
              <HabitIcon name={habit.name} className="size-4" />
              {habit.name}
            </button>
          );
        })}
        {starters.map((habit) => (
          <button
            key={habit.name}
            type="button"
            disabled={disabled || createHabits.isPending}
            aria-pressed={false}
            onClick={() =>
              createHabits.mutate([habit], { onSuccess: ([tag]) => onChange([...selected, tag.id]) })
            }
            className={`${chip} bg-fill text-ink-2 hover:bg-fill-hover ${
              mentioned.includes(habit) ? 'shadow-[inset_0_0_0_1.5px_var(--warn)]' : 'ring-panel'
            }`}
          >
            <HabitIcon name={habit.name} className="size-4" />
            {habit.name}
          </button>
        ))}
        <AddHabit
          accountId={accountId}
          disabled={disabled}
          onAdded={(habit) => onChange([...new Set([...selected, habit.id])])}
        />
      </div>
      <p className="mt-1.5 text-xs text-warn empty:hidden" aria-live="polite">
        {mentioned.length > 0 &&
          `Your note mentions ${mentioned.map((habit) => habit.name).join(' and ')}. Tap to count it.`}
      </p>
    </div>
  );
}
