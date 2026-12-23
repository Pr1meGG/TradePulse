import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accountsApi } from '../api/accountsApi';
import { analyticsApi } from '../api/analyticsApi';
import { ExitResultSummary } from '../components/dashboard/ExitResultSummary';
import { SharedFilterBar } from '../components/filters/SharedFilterBar';
import { filtersOf, useFilterStore } from '../stores/useFilterStore';
import { oneLine, zonedDay } from '../utils/formatters';

vi.mock('../api/accountsApi', () => ({ accountsApi: { getAccount: vi.fn() } }));
vi.mock('../api/analyticsApi', () => ({ analyticsApi: { getBreakdowns: vi.fn() } }));
vi.mock('../api/tagsApi', () => ({ tagsApi: { getTags: vi.fn().mockResolvedValue([]) } }));
vi.mock('../api/tradesApi', () => ({ tradesApi: { getStrategies: vi.fn().mockResolvedValue([]) } }));

const store = () => useFilterStore.getState();
const now = (accountId = 'a') => filtersOf(store(), accountId);

beforeEach(() => {
  vi.clearAllMocks();
  useFilterStore.setState({ accountId: null, filters: {}, drill: null });
});

describe('shared filters', () => {
  it('adds, removes and resets, and never leaks into another book', () => {
    store().change('a', { result: 'SL', page: 1 } as never);
    store().change('a', { symbol: 'TCS' });
    expect(now()).toEqual({ result: 'SL', symbol: 'TCS' });
    expect(now('b')).toEqual({});
    store().change('a', { result: undefined });
    expect(now()).toEqual({ symbol: 'TCS' });
    store().change('b', { search: 'x' });
    expect(now('b')).toEqual({ search: 'x' });
    store().reset('b');
    expect(now('b')).toEqual({});
  });

  it('drops what a chart tap added once he leaves, unless he changed a filter there', () => {
    store().change('a', { symbol: 'TCS' });
    store().openDrill('a', { result: 'SL' });
    expect(now()).toEqual({ symbol: 'TCS', result: 'SL' });
    store().endDrill();
    expect(now()).toEqual({ symbol: 'TCS' });

    store().openDrill('a', { result: 'SL' });
    store().change('a', { trade_type: 'BUY' });
    store().endDrill();
    expect(now()).toEqual({ symbol: 'TCS', result: 'SL', trade_type: 'BUY' });
  });

  it('reloads a figure with the filter picked in the bar, by the clock of the book', async () => {
    vi.mocked(accountsApi.getAccount).mockResolvedValue({ source_timezone: 'Asia/Kolkata' } as never);
    vi.mocked(analyticsApi.getBreakdowns).mockResolvedValue([]);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SharedFilterBar accountId="a" title="Analytics" />
        <ExitResultSummary accountId="a" />
      </QueryClientProvider>
    );
    await waitFor(() => expect(analyticsApi.getBreakdowns).toHaveBeenCalledWith('a', 'result', undefined));
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument();
    await waitFor(() => expect(accountsApi.getAccount).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-03-02' } });
    await waitFor(() =>
      expect(analyticsApi.getBreakdowns).toHaveBeenLastCalledWith('a', 'result', {
        start_date: '2026-03-01T18:30:00.000Z',
      })
    );
    expect(screen.getByLabelText('From date')).toHaveValue('2026-03-02');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute('aria-expanded', 'false');
  });
});

it('reads a day by the clock of the book, and fits a note on one line', () => {
  expect(zonedDay('2026-03-01T20:00:00Z', 'Asia/Kolkata')).toBe('2026-03-02');
  expect(oneLine('Long radar\nLate entry \n Result: BEP')).toBe('Long radar · Late entry · Result: BEP');
});
