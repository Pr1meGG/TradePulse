import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsApi } from '../api/analyticsApi';
import { tagsApi } from '../api/tagsApi';
import { HabitPicker } from '../components/habits/HabitPicker';
import { HabitsPanel } from '../components/habits/HabitsPanel';
import { mentionsHabit } from '../components/habits/habits';
import { whatIf } from '../components/habits/whatIf';
import { buildStrategyOptions } from '../components/journal/manualTradeHelpers';
import type { HabitReport } from '../types/analytics';

vi.mock('../api/analyticsApi', () => ({ analyticsApi: { getHabits: vi.fn() } }));
vi.mock('../api/tagsApi', () => ({
  tagsApi: { getTags: vi.fn(), createTag: vi.fn(), addToTrades: vi.fn() },
}));

const fomo = { id: 'h1', account_id: 'a', name: 'FOMO', color: '#fff', kind: 'HABIT' as const, words: 'fomo' };
const report: HabitReport = {
  net_pnl: 45,
  points: [100, 10, -40, -25].map((pnl, i) => ({ close_time: `2026-03-0${i + 1}T10:00:00Z`, pnl })),
  habits: [
    {
      tag_id: 'h1', name: 'FOMO', color: '#fff', words: 'fomo', trade_count: 2, net_pnl: -30,
      win_rate: 50, average_pnl: -15, positions: [1, 2],
      mentions: [
        { trade_id: 't4', close_time: '2026-03-04T10:00:00Z', net_pnl: -25, note: 'pure fomo entry' },
        { trade_id: 't5', close_time: '2026-03-04T11:00:00Z', net_pnl: 5, note: 'no fomo today' },
      ],
    },
  ],
};

const show = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>
  );

beforeEach(() => vi.clearAllMocks());

describe('habit sums', () => {
  it('leaves chosen trades out of the second total only', () => {
    expect(whatIf([100, 10, -40, -25], [1, 2])).toEqual({
      actual: [100, 110, 70, 45],
      without: [100, 100, 100, 75],
    });
    expect(whatIf([0.1, 0.2], []).actual[1]).toBe(0.3);
  });

  it('finds words from their start, and treats symbols as text', () => {
    expect(mentionsHabit('Overtrading again', 'overtrad, fomo')).toBe(true);
    expect(mentionsHabit('xfomo', 'fomo')).toBe(false);
    expect(mentionsHabit('anything', ' , ')).toBe(false);
    expect(mentionsHabit('a+b', 'a.b')).toBe(false);
  });

  it('keeps habits out of the strategy list', () => {
    expect(buildStrategyOptions([fomo, { id: 't', name: 'Breakout', color: '#fff' }])).toEqual(['radar', 'Breakout']);
  });
});

describe('HabitPicker', () => {
  it('points out a habit named in the note without picking it', async () => {
    vi.mocked(tagsApi.getTags).mockResolvedValue([fomo]);
    const onChange = vi.fn();
    show(<HabitPicker accountId="a" selected={[]} onChange={onChange} note="late fomo" />);
    expect(await screen.findByText(/Your note mentions FOMO/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'FOMO' }));
    expect(onChange).toHaveBeenCalledWith(['h1']);
  });

  it('creates a starter habit on its first tap', async () => {
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);
    vi.mocked(tagsApi.createTag).mockResolvedValue({ ...fomo, id: 'new' });
    const onChange = vi.fn();
    show(<HabitPicker accountId="a" selected={['x']} onChange={onChange} />);
    fireEvent.click(await screen.findByRole('button', { name: 'FOMO' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(['x', 'new']));
    expect(tagsApi.createTag).toHaveBeenCalledWith(expect.objectContaining({ name: 'FOMO', kind: 'HABIT' }));
  });
});

describe('AddHabit', () => {
  const type = (value: string) => {
    fireEvent.change(screen.getByRole('combobox', { name: 'New habit' }), { target: { value } });
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'New habit' }), { key: 'Enter' });
  };

  it('adds a habit of his own and picks it, without sending the trade form', async () => {
    vi.mocked(tagsApi.getTags).mockResolvedValue([fomo]);
    vi.mocked(tagsApi.createTag).mockResolvedValue({ ...fomo, id: 'new', name: 'Late entry' });
    const onChange = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    show(<form onSubmit={onSubmit}><HabitPicker accountId="a" selected={['h1']} onChange={onChange} /></form>);
    fireEvent.click(await screen.findByRole('button', { name: 'Add habit' }));
    type('  Late entry ');
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(['h1', 'new']));
    expect(tagsApi.createTag).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Late entry', words: 'late entry', kind: 'HABIT' })
    );
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Add habit' })).toBeInTheDocument();
  });

  it('picks the habit he already has when he types its name again', async () => {
    vi.mocked(tagsApi.getTags).mockResolvedValue([fomo]);
    const onChange = vi.fn();
    show(<HabitPicker accountId="a" selected={[]} onChange={onChange} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add habit' }));
    type('fomo');
    expect(onChange).toHaveBeenCalledWith(['h1']);
    expect(tagsApi.createTag).not.toHaveBeenCalled();
  });
});

describe('HabitsPanel', () => {
  it('says what the habit cost and opens its trades', async () => {
    vi.mocked(analyticsApi.getHabits).mockResolvedValue(report);
    const onOpenTrades = vi.fn();
    show(<HabitsPanel accountId="a" onOpenTrades={onOpenTrades} />);
    const detail = await screen.findByRole('region', { name: 'FOMO' });
    expect(detail).toHaveTextContent('FOMO cost you ₹30.00.');
    expect(detail).toHaveTextContent('Too few to judge.');
    expect(detail).toHaveTextContent('Without it+₹75.00');
    fireEvent.click(within(detail).getByRole('button', { name: 'See 2 trades' }));
    expect(onOpenTrades).toHaveBeenCalledWith({ tag_id: 'h1' });
  });

  it('counts only the noted trades he leaves ticked', async () => {
    vi.mocked(analyticsApi.getHabits).mockResolvedValue(report);
    vi.mocked(tagsApi.addToTrades).mockResolvedValue(1);
    show(<HabitsPanel accountId="a" onOpenTrades={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check 2 notes' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /no fomo today/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Count 1 trade' }));
    await waitFor(() => expect(tagsApi.addToTrades).toHaveBeenCalledWith('h1', ['t4'], 'a'));
  });
});
