import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tradesApi } from '../api/tradesApi';
import { dailyTotals } from '../components/dashboard/YearGrid';
import QuickJump from '../components/layout/QuickJump';
import { useAccountStore } from '../stores/useAccountStore';
import { usePreferencesStore } from '../stores/usePreferencesStore';
import type { EquityPoint } from '../types/analytics';
import type { Trade } from '../types/trade';
import { formatCompactInr, formatCurrency } from '../utils/formatters';

vi.mock('../api/tradesApi', () => ({ tradesApi: { getTrades: vi.fn() } }));

describe('hide amounts', () => {
  afterEach(() => act(() => usePreferencesStore.getState().setHideAmounts(false)));

  it('masks full and short amounts but keeps the sign', () => {
    usePreferencesStore.getState().setHideAmounts(true);
    expect(formatCurrency(1234.5, 'INR', true)).toBe('+₹••••');
    expect(formatCurrency(-1234.5)).toBe('-₹••••');
    expect(formatCompactInr(-7500)).toBe('-₹••••');

    usePreferencesStore.getState().setHideAmounts(false);
    expect(formatCompactInr(-7500)).toBe('-₹7.5k');
  });
});

describe('dailyTotals', () => {
  it('groups by the day in the book timezone', () => {
    const point = (timestamp: string, trade_pnl: number) => ({ timestamp, trade_pnl }) as EquityPoint;
    // 20:00 UTC on the 9th is already the 10th in India.
    const points = [point('2026-05-09T20:00:00Z', 100), point('2026-05-10T10:00:00Z', -40)];

    expect([...dailyTotals(points, 'Asia/Kolkata')]).toEqual([['2026-05-10', { net: 60, trades: 2 }]]);
    expect(dailyTotals(points, 'UTC').size).toBe(2);
  });
});

describe('QuickJump', () => {
  const onClose = vi.fn();
  const onNavigate = vi.fn();
  const onSelectTrade = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useAccountStore.setState({ selectedAccountId: 'acc-1' });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <QuickJump onClose={onClose} onNavigate={onNavigate} onSelectTrade={onSelectTrade} />
      </QueryClientProvider>
    );
  });

  it('goes to a page with the keyboard', () => {
    const input = screen.getByPlaceholderText('Find a trade, page or action');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'analyt' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith('analytics');
  });

  it('opens a trade the server found', async () => {
    vi.mocked(tradesApi.getTrades).mockResolvedValue({
      trades: [{ id: 't-9', symbol: 'INFY', ticket: '9', close_time: '2026-05-10T10:00:00Z', net_pnl: 250 } as Trade],
      totalCount: 1,
      page: 1,
      pageSize: 6,
    });
    fireEvent.change(screen.getByPlaceholderText('Find a trade, page or action'), {
      target: { value: 'radar' },
    });
    await screen.findByText('INFY');
    fireEvent.keyDown(screen.getByPlaceholderText('Find a trade, page or action'), { key: 'Enter' });
    await waitFor(() => expect(onSelectTrade).toHaveBeenCalledWith('t-9'));
  });
});
