import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Settings2 } from 'lucide-react';
import { analyticsApi } from '../../api/analyticsApi';
import { keepBook, useScope } from '../filters/useScope';
import type { HabitItem, HabitReport } from '../../types/analytics';
import type { LedgerFilter } from '../../types/trade';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { Pnl } from '../ui/Pnl';
import { Skeleton } from '../ui/Skeleton';
import { AddHabit } from './AddHabit';
import { HabitIcon, HabitsArt } from './HabitIcon';
import { STARTER_HABITS, useCreateHabits } from './habits';
import { MentionsModal } from './MentionsModal';
import { whatIf } from './whatIf';
import { WhatIfChart } from './WhatIfChart';

/** Fewer trades than this say little about a habit. */
const ENOUGH_TRADES = 10;

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface HabitsPanelProps {
  accountId: string;
  onOpenTrades: (filter: LedgerFilter) => void;
  onManage?: () => void;
}

export function HabitsPanel({ accountId, onOpenTrades, onManage }: HabitsPanelProps) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [isReviewing, setReviewing] = useState(false);
  const createHabits = useCreateHabits(accountId);
  const scope = useScope(accountId);
  const { data: report, isLoading, isError, refetch } = useQuery({
    queryKey: ['analytics', 'habits', accountId, ...scope.key],
    queryFn: () => analyticsApi.getHabits(accountId, scope.params),
    placeholderData: keepBook(accountId),
  });

  if (isLoading) {
    return (
      <Card className="panel">
        <CardHeader title="Habits" />
        <div role="status" aria-label="Loading habits" className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      </Card>
    );
  }
  if (isError || !report) {
    return (
      <Card className="panel">
        <CardHeader title="Habits" />
        <p role="alert" className="text-sm text-ink">Habits could not be loaded.</p>
        <Button className="mt-3 w-fit" onClick={() => void refetch()}>Try again</Button>
      </Card>
    );
  }
  if (report.habits.length === 0) {
    return (
      <Card className="panel">
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
          <HabitsArt />
          <h2 className="mt-5 text-xl font-semibold text-ink">What does a bad habit cost you?</h2>
          <p className="mt-1.5 max-w-[46ch] text-sm text-muted">
            Tag the trades where one crept in. This page then draws your total with and without them.
          </p>
          <ul className="mt-5 flex flex-wrap justify-center gap-2">
            {STARTER_HABITS.map((habit) => (
              <li key={habit.name} className="ring-panel flex min-h-10 items-center gap-2 rounded-lg bg-warn-soft px-3 text-sm font-semibold text-warn">
                <HabitIcon name={habit.name} className="size-4" />
                {habit.name}
              </li>
            ))}
          </ul>
          <Button
            variant="primary"
            className="mt-5"
            isLoading={createHabits.isPending}
            onClick={() => createHabits.mutate(STARTER_HABITS)}
          >
            Start with these four
          </Button>
          <p className="mb-2 mt-4 text-sm text-muted">or name your own</p>
          <AddHabit accountId={accountId} onAdded={(added) => setPickedId(added.id)} />
        </div>
      </Card>
    );
  }

  const habit = report.habits.find((item) => item.tag_id === pickedId) ?? report.habits[0];
  return (
    <Card className="panel">
      <CardHeader
        title="Habits"
        subtitle="The most expensive comes first"
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AddHabit accountId={accountId} onAdded={(added) => setPickedId(added.id)} />
            {onManage && (
              <Button onClick={onManage} leftIcon={<Settings2 className="size-4" aria-hidden="true" />}>
                Edit habits
              </Button>
            )}
          </div>
        }
      />
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <ul className="panel-body space-y-1.5" aria-label="Habits">
          {report.habits.map((item) => (
            <li key={item.tag_id}>
              <button
                type="button"
                aria-pressed={item === habit}
                onClick={() => setPickedId(item.tag_id)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left outline-offset-[-2px] transition-colors ${
                  item === habit ? 'bg-accent-soft shadow-[inset_0_0_0_1px_var(--accent)]' : 'ring-panel bg-sunken hover:bg-hover'
                }`}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-warn-soft text-warn">
                  <HabitIcon name={item.name} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{item.name}</span>
                  <span className="num block text-xs text-muted">
                    {item.trade_count ? count(item.trade_count, 'trade') : item.mentions.length ? count(item.mentions.length, 'note') + ' to check' : 'None yet'}
                  </span>
                </span>
                {item.trade_count > 0 && <Pnl value={item.net_pnl} className="text-sm font-semibold" />}
              </button>
            </li>
          ))}
        </ul>
        <HabitDetail
          key={habit.tag_id}
          report={report}
          habit={habit}
          onReview={() => setReviewing(true)}
          onOpenTrades={() => onOpenTrades({ tag_id: habit.tag_id })}
        />
      </div>
      {isReviewing && (
        <MentionsModal accountId={accountId} habit={habit} onClose={() => setReviewing(false)} />
      )}
    </Card>
  );
}

function HabitDetail({
  report,
  habit,
  onReview,
  onOpenTrades,
}: {
  report: HabitReport;
  habit: HabitItem;
  onReview: () => void;
  onOpenTrades: () => void;
}) {
  const { actual, without } = useMemo(
    () => whatIf(report.points.map((point) => point.pnl), habit.positions),
    [report, habit]
  );
  const isCost = habit.net_pnl < 0;
  const amount = formatCurrency(Math.abs(habit.net_pnl), 'INR');
  const mentions = habit.mentions.length;

  return (
    <section aria-label={habit.name} className="ring-panel flex min-h-0 min-w-0 flex-col rounded-lg bg-sunken p-4">
      {habit.trade_count === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <HabitsArt />
          <p className="mt-4 font-semibold text-ink">No trade is counted as {habit.name} yet</p>
          <p className="mt-1 max-w-[42ch] text-sm text-muted">
            {mentions
              ? `Your notes mention it on ${count(mentions, 'trade')}. Check them and they count.`
              : 'Tap it when you add a trade, or in the review of an old one.'}
          </p>
        </div>
      ) : (
        <>
          <p className="text-lg font-semibold leading-snug text-ink">
            {habit.net_pnl === 0 ? (
              <>{habit.name} broke even.</>
            ) : (
              <>
                {habit.name} {isCost ? 'cost you' : 'made you'}{' '}
                <span className={`num ${isCost ? 'text-loss' : 'text-gain'}`}>{amount}</span>.
              </>
            )}
          </p>
          <p className="num mt-0.5 text-sm text-muted">
            {count(habit.trade_count, 'trade')}, {formatPercent(habit.win_rate ?? 0, 0)} won,{' '}
            {formatCurrency(habit.average_pnl ?? 0, 'INR', true)} on average.
            {habit.trade_count < ENOUGH_TRADES && ' Too few to judge.'}
          </p>
          <dl className="mb-3 mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {(
              [
                ['As traded', report.net_pnl, 'bg-(--slate)'],
                ['Without it', without[without.length - 1], 'bg-link'],
              ] as const
            ).map(([label, value, colour]) => (
              <div key={label} className="flex items-center gap-2">
                <dt className="flex items-center gap-2 text-muted">
                  <span className={`h-0.75 w-4 rounded-full ${colour}`} aria-hidden="true" />
                  {label}
                </dt>
                <dd><Pnl value={value} className="font-semibold" /></dd>
              </div>
            ))}
          </dl>
          <WhatIfChart
            actual={actual}
            without={without}
            marks={habit.positions}
            start={report.points[0].close_time}
            end={report.points[report.points.length - 1].close_time}
          />
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {mentions > 0 && (
          <Button variant="primary" onClick={onReview}>
            Check {count(mentions, 'note')}
          </Button>
        )}
        {habit.trade_count > 0 && (
          <>
            <Button variant="outline" onClick={onOpenTrades}>
              See {count(habit.trade_count, 'trade')}
            </Button>
            <span className="text-xs text-muted">Simple subtraction, not a forecast.</span>
          </>
        )}
      </div>
    </section>
  );
}
