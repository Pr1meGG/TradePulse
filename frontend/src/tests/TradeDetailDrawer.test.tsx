import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TradeDetailDrawer } from '../components/journal/TradeDetailDrawer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { tradesApi } from '../api/tradesApi';
import { tagsApi } from '../api/tagsApi';
import { useToastStore } from '../stores/useToastStore';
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

const mockManualTrade: Trade = {
  id: 't-manual-200',
  account_id: 'acc-1',
  import_batch_id: null,
  ticket: 'MANUAL-1700000000-ABC',
  source: 'MANUAL',
  result: 'WIN',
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
      expect(swapRow).toHaveTextContent('$0.00');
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
      expect(screen.getByText('-$2.50')).toBeInTheDocument();
    });
  });

  describe('P1 — Trade Edit Action', () => {
    it('1. Edit action renders for manual trades and is hidden for imported trades', async () => {
      // Manual Trade: Edit button rendered
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);
      const { unmount } = renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      unmount();

      // Imported Trade: Edit button NOT rendered
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockImportedTrade);
      renderDrawer('t-100');

      await waitFor(() => {
        expect(screen.getByText(/42095368/)).toBeInTheDocument();
      });
      expect(screen.queryByRole('button', { name: /Edit trade/i })).not.toBeInTheDocument();
    });

    it('2. Edit form submits successfully with updated values', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);
      vi.mocked(tradesApi.updateTrade).mockResolvedValue({
        ...mockManualTrade,
        net_pnl: 250.0,
        symbol: 'ETHUSD',
        result: 'WIN',
      });

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      // Open Edit Form
      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      expect(screen.getByText(/Edit Manual Trade/i)).toBeInTheDocument();

      // Change PnL and Symbol
      const pnlInput = screen.getByPlaceholderText('e.g. 150.00');
      fireEvent.change(pnlInput, { target: { value: '250.00' } });

      const symbolInput = screen.getByPlaceholderText('e.g. BTCUSD');
      fireEvent.change(symbolInput, { target: { value: 'ethusd' } });

      // Save Changes
      const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(tradesApi.updateTrade).toHaveBeenCalledTimes(1);
        expect(tradesApi.updateTrade).toHaveBeenCalledWith(
          't-manual-200',
          expect.objectContaining({
            net_pnl: 250.0,
            symbol: 'ETHUSD',
            result: 'WIN',
          }),
          'acc-1'
        );
      });
    });

    it('3. Displays validation and error state on invalid input or server failure', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);
      vi.mocked(tradesApi.updateTrade).mockRejectedValue(
        new Error('Failed to update: validation error')
      );

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));

      // Invalid empty / non-numeric PnL
      const pnlInput = screen.getByPlaceholderText('e.g. 150.00');
      fireEvent.change(pnlInput, { target: { value: '' } });

      const form = screen.getByRole('form', { name: /Edit Trade Form/i });
      fireEvent.submit(form);

      expect(screen.getByText(/Please enter a valid P&L value/i)).toBeInTheDocument();
      expect(tradesApi.updateTrade).not.toHaveBeenCalled();

      // Now enter valid value but trigger server rejection
      fireEvent.change(pnlInput, { target: { value: '100' } });
      fireEvent.submit(form);

      await waitFor(() => {
        expect(screen.getByText(/Failed to update: validation error/i)).toBeInTheDocument();
      });
    });
  });

  describe('P1 — Trade Delete Action', () => {
    it('4. Delete confirmation modal opens with warning on delete button click', async () => {
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Delete trade/i })).toBeInTheDocument();
      });

      // Click Delete
      fireEvent.click(screen.getByRole('button', { name: /Delete trade/i }));

      // Verify modal is open
      expect(screen.getByRole('dialog', { name: /Delete Trade/i })).toBeInTheDocument();
      expect(
        screen.getByText(/Are you sure you want to delete Trade #MANUAL-1700000000-ABC/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/This action cannot be undone/i)
      ).toBeInTheDocument();
    });

    it('5. Successful delete calls API, closes modal, and closes drawer', async () => {
      const onCloseMock = vi.fn();
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);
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
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);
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

      // Drawer must NOT be closed on failure
      expect(onCloseMock).not.toHaveBeenCalled();
    });

    it('7. Query invalidation/refetch behavior on edit and delete', async () => {
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      vi.mocked(tradesApi.getTrade).mockResolvedValue(mockManualTrade);
      vi.mocked(tradesApi.updateTrade).mockResolvedValue(mockManualTrade);
      vi.mocked(tradesApi.deleteTrade).mockResolvedValue({
        deleted: true,
        trade_id: 't-manual-200',
      });

      renderDrawer('t-manual-200');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Edit trade/i })).toBeInTheDocument();
      });

      // Trigger Edit
      fireEvent.click(screen.getByRole('button', { name: /Edit trade/i }));
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trade', 't-manual-200'] });
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
      });

      // Trigger Delete
      fireEvent.click(screen.getByRole('button', { name: /Delete trade/i }));
      fireEvent.click(screen.getByRole('button', { name: /Delete Permanently/i }));

      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
      });
    });
  });
});
