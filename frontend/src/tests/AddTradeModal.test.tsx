import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AddTradeModal } from '../components/journal/AddTradeModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { tradesApi } from '../api/tradesApi';
import { useAccountStore } from '../stores/useAccountStore';

vi.mock('../api/tradesApi', () => ({
  tradesApi: {
    createManualTrade: vi.fn(),
  },
}));

describe('AddTradeModal Component', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    useAccountStore.setState({
      selectedAccountId: 'acc-test-123',
      isAddTradeModalOpen: true,
    });
  });

  const renderComponent = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <AddTradeModal />
      </QueryClientProvider>
    );

  it('renders the 5 authoritative fields without broker execution fields', () => {
    renderComponent();

    // Authoritative fields present
    expect(screen.getByText(/Register Trade/i)).toBeInTheDocument();
    expect(screen.getByText(/Date & Time/i)).toBeInTheDocument();
    expect(screen.getByText(/Trade Result/i)).toBeInTheDocument();
    expect(screen.getByText(/Realized P&L/i)).toBeInTheDocument();
    expect(screen.getByText(/Symbol/i)).toBeInTheDocument();
    expect(screen.getByText(/Trade Logic & Reason/i)).toBeInTheDocument();

    // Result buttons
    expect(screen.getByRole('button', { name: /Win/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Loss/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Trailing SL/i })).toBeInTheDocument();

    // Broker execution fields must NOT exist in the form
    expect(screen.queryByText(/Open Price/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Close Price/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lot Size/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Commission/i)).not.toBeInTheDocument();
  });

  it('submits manual trade with correct authoritative payload and formatted values', async () => {
    (tradesApi.createManualTrade as any).mockResolvedValue({
      id: 'trade-manual-1',
      account_id: 'acc-test-123',
      ticket: 'MANUAL-123',
      source: 'MANUAL',
      result: 'WIN',
      net_pnl: 450.0,
      symbol: 'BTCUSD',
      close_time: '2026-09-27T10:00:00.000Z',
    });

    renderComponent();

    const pnlInput = screen.getByPlaceholderText('150.00');
    fireEvent.change(pnlInput, { target: { value: '450.00' } });

    const symbolInput = screen.getByPlaceholderText(/e\.g\. BTCUSD/i);
    fireEvent.change(symbolInput, { target: { value: 'btcusd' } });

    const logicInput = screen.getByPlaceholderText(/4H resistance breakout/i);
    fireEvent.change(logicInput, { target: { value: 'Clean 4H breakout' } });

    const saveButton = screen.getByRole('button', { name: /Save Trade/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenCalledTimes(1);
      const callArgs = (tradesApi.createManualTrade as any).mock.calls[0][0];
      expect(callArgs.account_id).toBe('acc-test-123');
      expect(callArgs.result).toBe('WIN');
      expect(callArgs.net_pnl).toBe(450.0);
      expect(callArgs.symbol).toBe('BTCUSD');
      expect(callArgs.logic).toBe('Clean 4H breakout');
    });
  });

  it('standardizes negative P&L when LOSS result is selected', async () => {
    (tradesApi.createManualTrade as any).mockResolvedValue({
      id: 'trade-manual-2',
      account_id: 'acc-test-123',
      result: 'LOSS',
      net_pnl: -120.0,
    });

    renderComponent();

    // Select LOSS
    const lossButton = screen.getByRole('button', { name: /Loss/i });
    fireEvent.click(lossButton);

    // Enter positive 120 in P&L input
    const pnlInput = screen.getByPlaceholderText('-50.00');
    fireEvent.change(pnlInput, { target: { value: '120' } });

    const saveButton = screen.getByRole('button', { name: /Save Trade/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenCalledWith(
        expect.objectContaining({
          result: 'LOSS',
          net_pnl: -120,
        })
      );
    });
  });
});
