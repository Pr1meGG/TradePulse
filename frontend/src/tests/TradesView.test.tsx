import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TradesView } from '../views/TradesView';
import { accountsApi } from '../api/accountsApi';
import { tagsApi } from '../api/tagsApi';
import { buildTradeQueryParams, tradesApi } from '../api/tradesApi';
import { useAccountStore } from '../stores/useAccountStore';
import { useFilterStore } from '../stores/useFilterStore';
import { useToastStore } from '../stores/useToastStore';
import type { Trade } from '../types/trade';

vi.mock('../api/accountsApi', () => ({
  accountsApi: {
    getAccount: vi.fn(),
  },
}));

vi.mock('../api/tagsApi', () => ({
  tagsApi: {
    getTags: vi.fn(),
  },
}));

vi.mock('../api/tradesApi', async () => {
  const actual = await vi.importActual<typeof import('../api/tradesApi')>('../api/tradesApi');
  return {
    ...actual,
    tradesApi: {
      ...actual.tradesApi,
      getTrades: vi.fn(),
      getTrade: vi.fn(),
      updateAnnotation: vi.fn(),
      getStrategies: vi.fn(),
      exportCsv: vi.fn(),
    },
  };
});

function makeTrade(overrides: Partial<Trade> & { id: string; account_id: string }): Trade {
  return {
    import_batch_id: null,
    ticket: `MANUAL-${overrides.id}`,
    source: 'MANUAL',
    result: 'TP',
    strategy: 'radar',
    is_progress_eligible: true,
    is_demo: false,
    symbol: 'INFY',
    trade_type: 'BUY',
    quantity: 1,
    open_time: null,
    open_price: null,
    stop_loss: null,
    take_profit: null,
    close_time: '2026-05-10T10:00:00Z',
    close_price: null,
    duration_seconds: null,
    commission: null,
    taxes: null,
    swap: null,
    gross_pnl: null,
    net_pnl: 100,
    pnl_percentage: null,
    pips: null,
    created_at: '2026-05-10T10:00:00Z',
    updated_at: '2026-05-10T10:00:00Z',
    tags: [],
    annotation: null,
    ...overrides,
  };
}

describe('TradesView & buildTradeQueryParams Parity', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    useToastStore.setState({ toasts: [] });
    useFilterStore.setState({ accountId: null, filters: {}, drill: null });
    useAccountStore.setState({
      selectedAccountId: 'acc-1',
      isAddTradeModalOpen: false,
      isCreateAccountModalOpen: false,
      isCapitalEventsModalOpen: false,
    });

    vi.mocked(accountsApi.getAccount).mockImplementation(async (id) => ({
      id,
      name: id === 'acc-1' ? 'Manual QA' : 'Isolation QA',
      broker: 'Test Broker',
      account_number: null,
      currency: 'INR',
      source_timezone: 'Asia/Kolkata',
      initial_balance: null,
      is_active: true,
      created_at: '2026-05-01T00:00:00Z',
      updated_at: '2026-05-01T00:00:00Z',
    }));

    vi.mocked(tagsApi.getTags).mockImplementation(async (accountId) =>
      accountId === 'acc-1'
        ? [{ id: 'tag-1', account_id: 'acc-1', name: 'Playbook A', color: '#10B981' }]
        : []
    );

    vi.mocked(tradesApi.getStrategies).mockResolvedValue(['radar', 'VWAP Reclaim']);
    vi.mocked(tradesApi.exportCsv).mockResolvedValue(
      new Blob(['ID,Ticket\n1,MANUAL-1\n'], { type: 'text/csv' })
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  it('opens on the calendar day it was given', async () => {
    vi.mocked(tradesApi.getTrades).mockResolvedValue({
      account_id: 'acc-1',
      trades: [makeTrade({ id: 't-1', account_id: 'acc-1' })],
      totalCount: 1,
      page: 1,
      page_size: 25,
      total_pages: 1,
    } as never);
    useFilterStore.getState().openDrill('acc-1', {
      day: '2026-12-18',
      start_date: '2026-12-17T18:30:00.000Z',
      end_date: '2026-12-18T18:29:59.999999Z',
    });
    render(
      <QueryClientProvider client={queryClient}>
        <TradesView
          selectedTradeId={null}
          onSelectTrade={vi.fn()}
        />
      </QueryClientProvider>
    );

    await waitFor(() =>
      expect(vi.mocked(tradesApi.getTrades)).toHaveBeenCalledWith(
        expect.objectContaining({
          start_date: '2026-12-17T18:30:00.000Z',
          end_date: '2026-12-18T18:29:59.999999Z',
        }),
        expect.anything()
      )
    );
    expect(vi.mocked(tradesApi.getTrades).mock.calls[0][0]).not.toHaveProperty('day');
  });

  it('normalizes canonical query params consistently for list and export', () => {
    const params = buildTradeQueryParams({
      account_id: '  acc-1  ',
      start_date: '2026-05-10',
      end_date: '2026-05-10',
      symbol: '  xauusd ',
      trade_type: 'SELL',
      result: 'SL',
      strategy: '  VWAP Reclaim  ',
      tag_id: '  tag-1 ',
      search: '  trailing sl  ',
      page: 2,
      page_size: 25,
      sort_by: 'net_pnl',
      sort_order: 'asc',
    });

    expect(params).toEqual({
      account_id: 'acc-1',
      start_date: '2026-05-10T00:00:00.000Z',
      end_date: '2026-05-10T23:59:59.999999Z',
      symbol: 'XAUUSD',
      trade_type: 'SELL',
      result: 'SL',
      strategy: 'VWAP Reclaim',
      tag_id: 'tag-1',
      search: 'trailing sl',
      page: 2,
      page_size: 25,
      sort_by: 'net_pnl',
      sort_order: 'asc',
    });

    expect(
      buildTradeQueryParams({
        account_id: 'acc-1',
        end_date: '2026-05-10T23:59:59.999Z',
        page: 1,
        page_size: 25,
        sort_by: 'close_time',
        sort_order: 'desc',
      }).end_date
    ).toBe('2026-05-10T23:59:59.999999Z');
  });

  it('sends identical canonical filter, inclusive date, and sort params to getTrades and exportCsv, and exports every page', async () => {
    vi.mocked(tradesApi.getTrades).mockImplementation(async (params) => ({
      trades: [
        makeTrade({
          id: params.page === 2 ? 't-p2' : 't-p1',
          account_id: params.account_id,
          result: params.result === 'UNCLASSIFIED' ? null : (params.result ?? 'TP'),
          net_pnl: -250,
        }),
      ],
      totalCount: 30,
      page: params.page ?? 1,
      pageSize: params.page_size ?? 25,
    }));

    render(
      <QueryClientProvider client={queryClient}>
        <TradesView selectedTradeId={null} onSelectTrade={vi.fn()} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('30 total records')).toBeInTheDocument();
    });
    expect(screen.queryByText(/outcome/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Playbook A' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Search trades'), { target: { value: 'INFY' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Result' }), {
      target: { value: 'SL' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Strategy' }), {
      target: { value: 'VWAP Reclaim' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Side' }), {
      target: { value: 'SELL' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Symbol' }), {
      target: { value: 'btcusd' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Habit or tag' }), {
      target: { value: 'tag-1' },
    });
    fireEvent.change(screen.getByLabelText('From date'), {
      target: { value: '2026-05-10' },
    });
    fireEvent.change(screen.getByLabelText('To date'), {
      target: { value: '2026-05-10' },
    });

    fireEvent.click(screen.getByText(/Net P&L/i));
    await waitFor(() => {
      expect(vi.mocked(tradesApi.getTrades)).toHaveBeenLastCalledWith(
        {
          account_id: 'acc-1',
          search: 'INFY',
          result: 'SL',
          strategy: 'VWAP Reclaim',
          trade_type: 'SELL',
          symbol: 'BTCUSD',
          tag_id: 'tag-1',
          start_date: '2026-05-09T18:30:00.000Z',
          end_date: '2026-05-10T18:29:59.999999Z',
          page: 1,
          page_size: 25,
          sort_by: 'net_pnl',
          sort_order: 'desc',
        },
        expect.any(AbortSignal)
      );
      expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
    });

    // Advance to page 2 and verify Export CSV keeps the filters and sort but not the page
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    const expectedPage2Params = {
      account_id: 'acc-1',
      search: 'INFY',
      result: 'SL',
      strategy: 'VWAP Reclaim',
      trade_type: 'SELL',
      symbol: 'BTCUSD',
      tag_id: 'tag-1',
      start_date: '2026-05-09T18:30:00.000Z',
      end_date: '2026-05-10T18:29:59.999999Z',
      page: 2,
      page_size: 25,
      sort_by: 'net_pnl',
      sort_order: 'desc',
    };

    await waitFor(() => {
      expect(vi.mocked(tradesApi.getTrades)).toHaveBeenLastCalledWith(
        expectedPage2Params,
        expect.any(AbortSignal)
      );
      expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
    });

    const { page: _page, page_size: _pageSize, ...everyMatch } = expectedPage2Params;
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => {
      expect(vi.mocked(tradesApi.exportCsv)).toHaveBeenCalledWith(
        everyMatch,
        expect.any(AbortSignal)
      );
    });
    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.title)).toContain('30 trades exported')
    );
  });

  it('resets filters and pagination on account switch so prior account filters never leak', async () => {
    vi.mocked(tradesApi.getTrades).mockImplementation(async (params) => ({
      trades: [
        makeTrade({
          id: `${params.account_id}-t1`,
          account_id: params.account_id,
          symbol: params.account_id === 'acc-1' ? 'RELIANCE' : 'NIFTY',
        }),
      ],
      totalCount: 1,
      page: params.page ?? 1,
      pageSize: params.page_size ?? 25,
    }));

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <TradesView selectedTradeId={null} onSelectTrade={vi.fn()} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('RELIANCE').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Result' }), {
      target: { value: 'SL' },
    });
    fireEvent.change(screen.getByLabelText('Search trades'), {
      target: { value: 'RELIANCE' },
    });

    await waitFor(() => {
      expect(vi.mocked(tradesApi.getTrades)).toHaveBeenLastCalledWith(
        expect.objectContaining({
          account_id: 'acc-1',
          result: 'SL',
          search: 'RELIANCE',
        }),
        expect.any(AbortSignal)
      );
    });

    useAccountStore.setState({ selectedAccountId: 'acc-2' });
    rerender(
      <QueryClientProvider client={queryClient}>
        <TradesView selectedTradeId={null} onSelectTrade={vi.fn()} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('NIFTY').length).toBeGreaterThan(0);
    });

    const acc2Calls = vi
      .mocked(tradesApi.getTrades)
      .mock.calls.map(([p]) => p)
      .filter((p) => p.account_id === 'acc-2');
    expect(acc2Calls.length).toBeGreaterThan(0);
    for (const call of acc2Calls) {
      expect(call.result).toBeUndefined();
      expect(call.search).toBeUndefined();
      expect(call.page).toBe(1);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => {
      expect(vi.mocked(tradesApi.exportCsv)).toHaveBeenLastCalledWith(
        {
          account_id: 'acc-2',
          sort_by: 'close_time',
          sort_order: 'desc',
        },
        expect.any(AbortSignal)
      );
    });
  });

  it('clamps out-of-range page when filter narrows totalCount and handles zero matches', async () => {
    vi.mocked(tradesApi.getTrades).mockImplementation(async (params) => {
      if (params.search === 'EMPTY') {
        return { trades: [], totalCount: 0, page: params.page ?? 1, pageSize: 25 };
      }
      return {
        trades: [makeTrade({ id: 't-1', account_id: params.account_id })],
        totalCount: 30,
        page: params.page ?? 1,
        pageSize: 25,
      };
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TradesView selectedTradeId={null} onSelectTrade={vi.fn()} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Search trades'), { target: { value: 'EMPTY' } });
    await waitFor(() => {
      expect(screen.getByText('0 total records')).toBeInTheDocument();
      expect(screen.getByText(/No matching trade records found/i)).toBeInTheDocument();
    });
  });

  it('steps from the last trade of a page onto the next page', async () => {
    const first = makeTrade({ id: 't-1', account_id: 'acc-1' });
    const second = makeTrade({ id: 't-2', account_id: 'acc-1' });
    vi.mocked(tradesApi.getTrades).mockImplementation(async (params) => ({
      trades: params.page === 2 ? [second] : [first],
      totalCount: 26,
      page: params.page ?? 1,
      pageSize: 25,
    }));
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);
    const onSelectTrade = vi.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <TradesView selectedTradeId="t-1" onSelectTrade={onSelectTrade} />
      </QueryClientProvider>
    );

    const next = await screen.findByRole('button', { name: 'Next trade' });
    expect(screen.getByRole('button', { name: 'Previous trade' })).toBeDisabled();
    fireEvent.click(next);
    await waitFor(() => expect(onSelectTrade).toHaveBeenCalledWith('t-2'));
  });

  describe('on a wide screen', () => {
    beforeEach(() => {
      window.matchMedia = vi.fn((query: string) => ({
        matches: query.includes('min-width: 1024px'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })) as never;
      const trades = ['t-1', 't-2'].map((id) => makeTrade({ id, account_id: 'acc-1' }));
      vi.mocked(tradesApi.getTrades).mockResolvedValue({ trades, totalCount: 2, page: 1, pageSize: 25 } as never);
      vi.mocked(tradesApi.getTrade).mockImplementation(async (id) => trades.find((trade) => trade.id === id)!);
      vi.mocked(tradesApi.updateAnnotation).mockResolvedValue(trades[0]);
    });
    afterEach(() => {
      delete (window as Partial<Window>).matchMedia;
    });
    const view = (id: string | null, onSelectTrade = vi.fn()) => (
      <QueryClientProvider client={queryClient}>
        <TradesView selectedTradeId={id} onSelectTrade={onSelectTrade} />
      </QueryClientProvider>
    );

    it('opens the trade beside the list and walks it with the arrow keys', async () => {
      const onSelectTrade = vi.fn();
      const { container } = render(view('t-1', onSelectTrade));
      expect(await screen.findByRole('region', { name: /^Trade #/ })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(container.querySelector('[aria-current]')).toHaveAttribute('data-trade-id', 't-1'));
      const note = await screen.findByLabelText('Note');
      fireEvent.keyDown(note, { key: 'ArrowDown' });
      expect(onSelectTrade).not.toHaveBeenCalled();
      fireEvent.keyDown(document.body, { key: 'ArrowDown' });
      expect(onSelectTrade).toHaveBeenCalledWith('t-2');
    });

    it('saves a half-written note when he moves on, once, to the right trade', async () => {
      const { rerender } = render(view('t-1'));
      const note = await screen.findByLabelText('Note');
      rerender(view('t-2'));
      await screen.findByLabelText('Note');
      expect(tradesApi.updateAnnotation).not.toHaveBeenCalled();
      rerender(view('t-1'));
      expect(note).not.toBeInTheDocument();
      fireEvent.change(await screen.findByLabelText('Note'), { target: { value: 'late entry' } });
      rerender(view('t-2'));
      await waitFor(() => expect(tradesApi.updateAnnotation).toHaveBeenCalledTimes(1));
      expect(tradesApi.updateAnnotation).toHaveBeenCalledWith('t-1', expect.objectContaining({ notes: 'late entry' }), 'acc-1');
    });
  });
});
