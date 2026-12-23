import { act, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TradeDetailDrawer } from '../components/journal/TradeDetailDrawer';
import { analyticsApi } from '../api/analyticsApi';
import { tagsApi } from '../api/tagsApi';
import { tradesApi } from '../api/tradesApi';
import { useToastStore } from '../stores/useToastStore';
import type { KPIHUDMetrics } from '../types/analytics';
import type { Trade } from '../types/trade';

vi.mock('../api/tradesApi', () => ({
  tradesApi: {
    getTrade: vi.fn(),
    updateTrade: vi.fn(),
    deleteTrade: vi.fn(),
    updateAnnotation: vi.fn(),
  },
}));

vi.mock('../api/tagsApi', () => ({
  tagsApi: {
    getTags: vi.fn(),
  },
}));

vi.mock('../api/analyticsApi', () => ({
  analyticsApi: {
    getSummary: vi.fn(),
  },
}));

const mockSummary: KPIHUDMetrics = {
  total_trades: 2,
  winning_trades: 1,
  losing_trades: 1,
  breakeven_trades: 0,
  win_rate: 50,
  loss_rate: 50,
  gross_profit: 180,
  gross_loss: 50,
  net_pnl: 130,
  profit_factor: 3.6,
  avg_win: 180,
  avg_loss: 50,
  win_loss_ratio: 3.6,
  expectancy: 65,
  max_drawdown: -50,
  max_drawdown_percentage: null,
  max_win_streak: 1,
  max_loss_streak: 1,
  current_streak: 1,
  best_trade: 180,
  worst_trade: -50,
  avg_duration_seconds: 0,
  starting_balance: null,
  current_equity: null,
  total_return_percentage: null,
  manual_trade_count: 1,
  strategies: ['radar', 'Mean Reversion'],
};

const mockImportedTrade: Trade = {
  id: 't-100',
  account_id: 'acc-1',
  import_batch_id: 'b-1',
  ticket: '42095368',
  source: 'IMPORT',
  result: 'WIN',
  symbol: 'XAUUSD',
  trade_type: 'BUY',
  quantity: 0.1,
  open_time: '2025-05-14T10:00:00Z',
  open_price: 2350.5,
  stop_loss: 2345.0,
  take_profit: 2360.0,
  close_time: '2025-05-14T11:30:00Z',
  close_price: 2380.5,
  duration_seconds: 5400,
  commission: -0.5,
  taxes: 0,
  swap: null,
  gross_pnl: 30.5,
  net_pnl: 30.0,
  pnl_percentage: null,
  pips: 30.0,
  created_at: '2025-05-14T11:30:00Z',
  updated_at: '2025-05-14T11:30:00Z',
  tags: [],
  annotation: null,
};

const mockLegacyManualTrade: Trade = {
  id: 't-manual-200',
  account_id: 'acc-1',
  import_batch_id: null,
  ticket: 'MANUAL-1700000000-ABC',
  source: 'MANUAL',
  result: 'WIN',
  strategy: null,
  is_progress_eligible: false,
  is_demo: false,
  symbol: 'BTCUSD',
  trade_type: null,
  quantity: null,
  open_time: null,
  open_price: null,
  stop_loss: null,
  take_profit: null,
  close_time: '2026-09-28T10:00:00Z',
  close_price: null,
  duration_seconds: null,
  commission: null,
  taxes: null,
  swap: null,
  gross_pnl: null,
  net_pnl: 150.0,
  pnl_percentage: null,
  pips: null,
  created_at: '2026-09-28T10:00:00Z',
  updated_at: '2026-09-28T10:00:00Z',
  tags: [],
  annotation: null,
};

const mockSixFieldManualTrade: Trade = {
  ...mockLegacyManualTrade,
  id: 't-manual-six',
  ticket: 'MANUAL-1700000100-SIX',
  result: 'TP',
  strategy: 'radar',
  is_progress_eligible: true,
  symbol: 'XAUUSD',
  trade_type: 'BUY',
  quantity: 0.5,
  net_pnl: 180.0,
};

describe('TradeDetailDrawer Component', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);
    vi.mocked(analyticsApi.getSummary).mockResolvedValue(mockSummary);
    useToastStore.setState({ toasts: [] });
  });

  const renderDrawer = (tradeId: string = 't-100', onClose = vi.fn()) =>
    render(
      <QueryClientProvider client={queryClient}>
        <TradeDetailDrawer
          tradeId={tradeId}
          accountId="acc-1"
          currency="USD"
          onClose={onClose}
        />
      </QueryClientProvider>
    );

  describe('Swap Semantics', () => {
    it('hides Overnight Swap row when swap is null', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue({
        ...mockImportedTrade,
        swap: null,
      });

      renderDrawer('t-100');

      await waitFor(() => {
        expect(screen.getByText(/42095368/)).toBeInTheDocument();
      });

      expect(screen.queryByText(/Overnight Swap:/i)).not.toBeInTheDocument();
    });

    it('renders Overnight Swap row when swap is explicitly 0.0', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue({
        ...mockImportedTrade,
        taxes: -0.25,
        swap: 0.0,
      });

      renderDrawer('t-100');

      await waitFor(() => {
        expect(screen.getByText(/42095368/)).toBeInTheDocument();
      });

      const swapLabel = screen.getByText(/Overnight Swap:/i);
      expect(swapLabel).toBeInTheDocument();
      const swapRow = swapLabel.closest('div');
      expect(swapRow).toHaveTextContent('₹0.00');
    });

    it('renders Overnight Swap row when swap is negative non-zero', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue({
        ...mockImportedTrade,
        swap: -2.5,
      });

      renderDrawer('t-100');

      await waitFor(() => {
        expect(screen.getByText(/42095368/)).toBeInTheDocument();
      });

      expect(screen.getByText(/Overnight Swap:/i)).toBeInTheDocument();
      expect(screen.getByText('-₹2.50')).toBeInTheDocument();
    });
  });

  describe('P1 — Trade Edit Action', () => {
    it('1. Edit action renders for manual trades and is hidden for imported trades', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      const { unmount } = renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });
      expect(screen.getByText('Unclassified')).toBeInTheDocument();

      unmount();

      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockImportedTrade);
      renderDrawer('t-100');

      await waitFor(() => {
        expect(screen.getByText(/42095368/)).toBeInTheDocument();
      });
      expect(screen.queryByRole('button', { name: /Edit trade/i })).not.toBeInTheDocument();
    });

    it('2. Legacy Unclassified edit omits result and date unless explicitly changed', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.updateTrade).mockResolvedValue({
        ...mockLegacyManualTrade,
        net_pnl: 250.0,
        symbol: 'ETHUSD',
      });

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      const form = screen.getByRole('form', { name: /Edit Trade Form/i });
      expect(within(form).getByText('(Unclassified)')).toBeInTheDocument();

      const resultGroup = within(form).getByRole('group', { name: /Result/i });
      for (const btn of within(resultGroup).getAllByRole('button')) {
        expect(btn).toHaveAttribute('aria-pressed', 'false');
      }

      fireEvent.change(within(form).getByLabelText(/Net P&L/i), {
        target: { value: '250.00' },
      });
      fireEvent.change(within(form).getByLabelText(/Symbol/i), {
        target: { value: 'ethusd' },
      });

      fireEvent.click(within(form).getByRole('button', { name: /Save changes/i }));

      await waitFor(() => {
        expect(tradesApi.updateTrade).toHaveBeenCalledTimes(1);
      });

      const [calledId, payload, calledAccountId] = vi.mocked(tradesApi.updateTrade).mock.calls[0];
      expect(calledId).toBe('t-manual-200');
      expect(calledAccountId).toBe('acc-1');
      expect(payload).toEqual({
        net_pnl: 250.0,
        symbol: 'ETHUSD',
      });
      expect('result' in payload).toBe(false);
      expect('date' in payload).toBe(false);
    });

    it('2b. Legacy Unclassified edit sends result and date when explicitly changed', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.updateTrade).mockResolvedValue({
        ...mockLegacyManualTrade,
        result: 'MANUAL_CLOSE',
      });

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      const form = screen.getByRole('form', { name: /Edit Trade Form/i });

      fireEvent.change(within(form).getByLabelText(/Date & Time/i), {
        target: { value: '2026-09-29T14:30' },
      });
      const resultGroup = within(form).getByRole('group', { name: /Result/i });
      fireEvent.click(within(resultGroup).getByRole('button', { name: /^Manual close$/i }));

      fireEvent.click(within(form).getByRole('button', { name: /Save changes/i }));

      await waitFor(() => {
        expect(tradesApi.updateTrade).toHaveBeenCalledWith(
          't-manual-200',
          expect.objectContaining({
            net_pnl: 150.0,
            symbol: 'BTCUSD',
            result: 'MANUAL_CLOSE',
            date: expect.any(String),
          }),
          'acc-1'
        );
      });
    });

    it('2c. Six-field manual trade edit supports signed P&L, summary/tag strategies, and custom strategy', async () => {
      vi.mocked(tagsApi.getTags).mockResolvedValue([
        { id: 'tag-1', name: 'Breakout', color: '#3B82F6' },
      ]);
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockSixFieldManualTrade);
      vi.mocked(tradesApi.updateTrade).mockResolvedValue({
        ...mockSixFieldManualTrade,
        trade_type: 'SELL',
        quantity: 1.25,
        net_pnl: -45.5,
        strategy: 'London Fade',
      });

      renderDrawer('t-manual-six');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      // Header displays Side, Result, and Strategy chips
      expect(screen.getByText('BUY')).toBeInTheDocument();
      expect(screen.getByText('TP')).toBeInTheDocument();
      expect(screen.getByText('radar')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      const form = screen.getByRole('form', { name: /Edit Trade Form/i });

      const strategySelect = within(form).getByRole('combobox', {
        name: /^Strategy/i,
      }) as HTMLSelectElement;
      await waitFor(() => {
        const optionValues = Array.from(strategySelect.options).map((o) => o.value);
        expect(optionValues).toContain('radar');
        expect(optionValues).toContain('Breakout');
        expect(optionValues).toContain('Mean Reversion');
      });

      const sideGroup = within(form).getByRole('group', { name: /Side/i });
      fireEvent.click(within(sideGroup).getByRole('button', { name: /^Sell$/i }));
      fireEvent.change(within(form).getByLabelText(/Lots/i), { target: { value: '1.25' } });
      fireEvent.change(within(form).getByLabelText(/Net P&L/i), { target: { value: '-45.50' } });
      fireEvent.change(strategySelect, { target: { value: '__CUSTOM_STRATEGY__' } });
      fireEvent.change(within(form).getByLabelText(/Custom strategy/i), {
        target: { value: '  London Fade  ' },
      });

      fireEvent.click(within(form).getByRole('button', { name: /Save changes/i }));

      await waitFor(() => {
        expect(tradesApi.updateTrade).toHaveBeenCalledWith(
          't-manual-six',
          {
            symbol: 'XAUUSD',
            trade_type: 'SELL',
            quantity: 1.25,
            net_pnl: -45.5,
            strategy: 'London Fade',
            result: 'TP',
          },
          'acc-1'
        );
      });
    });

    it('3. Displays validation and error state on invalid input or server failure', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.updateTrade).mockRejectedValue(
        new Error('Failed to update: validation error')
      );

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      const form = screen.getByRole('form', { name: /Edit Trade Form/i });

      const pnlInput = within(form).getByLabelText(/Net P&L/i);
      fireEvent.change(pnlInput, { target: { value: '' } });
      fireEvent.submit(form);

      expect(within(form).getByRole('alert')).toHaveTextContent(/Enter Net P&L/i);
      expect(tradesApi.updateTrade).not.toHaveBeenCalled();

      fireEvent.change(pnlInput, { target: { value: '100' } });
      fireEvent.submit(form);

      await waitFor(() => {
        expect(within(form).getByRole('alert')).toHaveTextContent(
          /Failed to update: validation error/i
        );
      });
    });
  });

  describe('P1 — Trade Delete Action', () => {
    it('4. Delete confirmation modal opens with warning on delete button click', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Delete trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Delete trade/i }));

      expect(screen.getByRole('dialog', { name: /Delete Trade/i })).toBeInTheDocument();
      expect(
        screen.getByText(/Are you sure you want to delete Trade #MANUAL-1700000000-ABC/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/This action cannot be undone/i)).toBeInTheDocument();
    });

    it('5. Successful delete calls API, closes modal, and closes drawer', async () => {
      const onCloseMock = vi.fn();
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.deleteTrade).mockResolvedValue({
        deleted: true,
        trade_id: 't-manual-200',
      });

      renderDrawer('t-manual-200', onCloseMock);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Delete trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Delete trade/i }));

      const confirmBtn = screen.getByRole('button', { name: /Delete Permanently/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(tradesApi.deleteTrade).toHaveBeenCalledWith('t-manual-200', 'acc-1');
        expect(onCloseMock).toHaveBeenCalledTimes(1);
      });
    });

    it('6. Failed delete handles error and leaves drawer open with feedback', async () => {
      const onCloseMock = vi.fn();
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.deleteTrade).mockRejectedValue(new Error('Network delete failure'));

      renderDrawer('t-manual-200', onCloseMock);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Delete trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Delete trade/i }));

      const confirmBtn = screen.getByRole('button', { name: /Delete Permanently/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(tradesApi.deleteTrade).toHaveBeenCalledWith('t-manual-200', 'acc-1');
      });

      expect(onCloseMock).not.toHaveBeenCalled();
    });

    it('7. Query invalidation/refetch behavior on edit and delete', async () => {
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.updateTrade).mockResolvedValue(mockLegacyManualTrade);
      vi.mocked(tradesApi.deleteTrade).mockResolvedValue({
        deleted: true,
        trade_id: 't-manual-200',
      });

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));

      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trade', 't-manual-200'] });
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
      });

      fireEvent.click(screen.getByRole('button', { name: /Delete trade/i }));
      fireEvent.click(screen.getByRole('button', { name: /Delete Permanently/i }));

      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
      });
    });

    it('keeps a note typed while an earlier save is on its way', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockLegacyManualTrade);
      renderDrawer('t-manual-200');
      const note = await screen.findByLabelText('Note');
      fireEvent.change(note, { target: { value: 'first thought' } });

      const saved = {
        ...mockLegacyManualTrade,
        annotation: { notes: 'first thought', mistake_category: null, rating: null, updated_at: '2026-09-28T10:00:00Z' },
      };
      fireEvent.change(note, { target: { value: 'first thought, and a second' } });
      act(() => {
        queryClient.setQueriesData({ queryKey: ['trade', 't-manual-200'] }, saved);
      });
      expect(note).toHaveValue('first thought, and a second');
    });

    it('says so when a trade cannot be loaded', async () => {
      vi.mocked(tradesApi.getTrade).mockRejectedValue(new Error('down'));
      renderDrawer('t-manual-200');
      expect(await screen.findByText('This trade could not be loaded.')).toBeInTheDocument();
    });
  });
});
