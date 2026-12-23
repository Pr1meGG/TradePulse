import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AddTradeModal } from '../components/journal/AddTradeModal';
import { analyticsApi } from '../api/analyticsApi';
import { tagsApi } from '../api/tagsApi';
import { tradesApi } from '../api/tradesApi';
import { useAccountStore } from '../stores/useAccountStore';
import { useToastStore } from '../stores/useToastStore';
import type { KPIHUDMetrics } from '../types/analytics';
import type { Trade } from '../types/trade';

vi.mock('../api/tradesApi', () => ({
  tradesApi: {
    createManualTrade: vi.fn(),
  },
}));

vi.mock('../api/analyticsApi', () => ({
  analyticsApi: {
    getSummary: vi.fn(),
  },
}));

vi.mock('../api/tagsApi', () => ({
  tagsApi: {
    getTags: vi.fn(),
  },
}));

const baseSummary: KPIHUDMetrics = {
  total_trades: 0,
  winning_trades: 0,
  losing_trades: 0,
  breakeven_trades: 0,
  win_rate: 0,
  loss_rate: 0,
  gross_profit: 0,
  gross_loss: 0,
  net_pnl: 0,
  profit_factor: null,
  avg_win: 0,
  avg_loss: 0,
  win_loss_ratio: null,
  expectancy: 0,
  max_drawdown: 0,
  max_drawdown_percentage: null,
  max_win_streak: 0,
  max_loss_streak: 0,
  current_streak: 0,
  best_trade: 0,
  worst_trade: 0,
  avg_duration_seconds: 0,
  starting_balance: null,
  current_equity: null,
  total_return_percentage: null,
  manual_trade_count: 3,
  strategies: ['radar', 'ORB Scalp'],
};

const makeManualTradeResponse = (overrides: Partial<Trade> = {}): Trade => ({
  id: 'trade-manual-1',
  account_id: 'acc-test-123',
  import_batch_id: null,
  ticket: 'MANUAL-1700000000-ABC',
  source: 'MANUAL',
  result: 'TP',
  strategy: 'radar',
  is_progress_eligible: true,
  is_demo: false,
  symbol: 'BTCUSD',
  trade_type: 'BUY',
  quantity: 0.25,
  open_time: null,
  open_price: null,
  stop_loss: null,
  take_profit: null,
  close_time: '2026-09-27T10:00:00.000Z',
  close_price: null,
  duration_seconds: null,
  commission: null,
  taxes: null,
  swap: null,
  gross_pnl: null,
  net_pnl: 450.5,
  pnl_percentage: null,
  pips: null,
  created_at: '2026-09-27T10:00:00.000Z',
  updated_at: '2026-09-27T10:00:00.000Z',
  tags: [],
  annotation: null,
  ...overrides,
});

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

    vi.mocked(analyticsApi.getSummary).mockResolvedValue(baseSummary);
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);

    useToastStore.setState({ toasts: [] });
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

  const fillSixFields = ({
    symbol = 'btcusd',
    side = 'Buy',
    lots = '0.25',
    netPnl = '450.50',
    strategy,
    customStrategy,
    result = 'TP',
  }: {
    symbol?: string;
    side?: 'Buy' | 'Sell';
    lots?: string;
    netPnl?: string;
    strategy?: string;
    customStrategy?: string;
    result?: 'TP' | 'SL' | 'Trailing SL' | 'Manual close';
  } = {}) => {
    fireEvent.change(screen.getByLabelText(/Symbol/i), { target: { value: symbol } });

    const sideGroup = screen.getByRole('group', { name: /Side/i });
    fireEvent.click(within(sideGroup).getByRole('button', { name: new RegExp(`^${side}$`, 'i') }));

    fireEvent.change(screen.getByLabelText(/Lots/i), { target: { value: lots } });
    fireEvent.change(screen.getByLabelText(/Net P&L/i), { target: { value: netPnl } });

    if (strategy !== undefined) {
      fireEvent.change(screen.getByRole('combobox', { name: /^Strategy/i }), {
        target: { value: strategy },
      });
    }
    if (customStrategy !== undefined) {
      fireEvent.change(screen.getByLabelText(/Custom strategy/i), {
        target: { value: customStrategy },
      });
    }

    const resultGroup = screen.getByRole('group', { name: /Result/i });
    fireEvent.click(within(resultGroup).getByRole('button', { name: new RegExp(`^${result}$`, 'i') }));
  };

  it('renders the 6 authoritative fields and progress counter without broker execution fields', async () => {
    vi.mocked(tagsApi.getTags).mockResolvedValue([
      { id: 'tag-1', name: 'Breakout', color: '#3B82F6' },
    ]);

    renderComponent();

    expect(screen.getByRole('dialog', { name: /Register Trade/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('3 / 100 manual trades entered')).toBeInTheDocument();
    });

    // Authoritative 6 fields via accessible selectors
    expect(screen.getByLabelText(/Symbol/i)).toBeInTheDocument();
    const sideGroup = screen.getByRole('group', { name: /Side/i });
    expect(within(sideGroup).getByRole('button', { name: /^Buy$/i })).toBeInTheDocument();
    expect(within(sideGroup).getByRole('button', { name: /^Sell$/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Lots/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Net P&L/i)).toBeInTheDocument();

    const strategySelect = screen.getByRole('combobox', { name: /^Strategy/i }) as HTMLSelectElement;
    expect(strategySelect.value).toBe('radar');
    const optionValues = Array.from(strategySelect.options).map((o) => o.value);
    expect(optionValues[0]).toBe('radar');
    expect(optionValues).toContain('Breakout');
    expect(optionValues).toContain('ORB Scalp');
    expect(optionValues).toContain('__CUSTOM_STRATEGY__');

    const resultGroup = screen.getByRole('group', { name: /Result/i });
    expect(within(resultGroup).getByRole('button', { name: /^TP$/i })).toBeInTheDocument();
    expect(within(resultGroup).getByRole('button', { name: /^SL$/i })).toBeInTheDocument();
    expect(within(resultGroup).getByRole('button', { name: /^Trailing SL$/i })).toBeInTheDocument();
    expect(within(resultGroup).getByRole('button', { name: /^Manual close$/i })).toBeInTheDocument();

    // Broker execution fields must NOT exist in the form
    expect(screen.queryByText(/Open Price/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Close Price/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Commission/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Overnight Swap/i)).not.toBeInTheDocument();
  });

  it('guarantees radar as first strategy option even when summary and tags are empty or mixed-case', async () => {
    vi.mocked(analyticsApi.getSummary).mockResolvedValue({
      ...baseSummary,
      manual_trade_count: 0,
      strategies: ['Radar', 'Alpha'],
    });
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('0 / 100 manual trades entered')).toBeInTheDocument();
    });

    const strategySelect = screen.getByRole('combobox', { name: /^Strategy/i }) as HTMLSelectElement;
    const optionValues = Array.from(strategySelect.options).map((o) => o.value);
    expect(optionValues).toEqual(['radar', 'Alpha', '__CUSTOM_STRATEGY__']);
    expect(strategySelect.value).toBe('radar');
  });

  it('submits six-field manual trade with formatted symbol, default radar strategy, and closes modal', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(tradesApi.createManualTrade).mockResolvedValue(makeManualTradeResponse());

    renderComponent();
    fillSixFields();

    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenCalledTimes(1);
    });
    expect(tradesApi.createManualTrade).toHaveBeenCalledWith({
      account_id: 'acc-test-123',
      symbol: 'BTCUSD',
      trade_type: 'BUY',
      quantity: 0.25,
      net_pnl: 450.5,
      strategy: 'radar',
      result: 'TP',
    });

    await waitFor(() => {
      expect(useAccountStore.getState().isAddTradeModalOpen).toBe(false);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
  });

  it('sends the optional note with the trade and clears it for the next one', async () => {
    vi.mocked(tradesApi.createManualTrade).mockResolvedValue(makeManualTradeResponse());
    renderComponent();
    fillSixFields();

    const note = screen.getByLabelText(/^Note/);
    fireEvent.change(note, { target: { value: '  Entered late, news at 2:30  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & add next/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenCalledWith(
        expect.objectContaining({ logic: 'Entered late, news at 2:30' })
      );
    });
    await waitFor(() => expect(note).toHaveValue(''));
  });

  it('preserves signed Net P&L as entered for opposite signs and zero without flipping', async () => {
    vi.mocked(tradesApi.createManualTrade).mockResolvedValue(
      makeManualTradeResponse({ result: 'SL', net_pnl: 120.5 })
    );

    renderComponent();

    // SL with positive P&L stays positive
    fillSixFields({
      symbol: 'XAUUSD',
      side: 'Sell',
      lots: '0.1',
      netPnl: '+120.50',
      result: 'SL',
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & add next/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          result: 'SL',
          net_pnl: 120.5,
        })
      );
    });

    // TP with negative P&L stays negative
    fillSixFields({
      symbol: 'EURUSD',
      side: 'Buy',
      lots: '0.5',
      netPnl: '-45.25',
      result: 'TP',
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & add next/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          result: 'TP',
          net_pnl: -45.25,
        })
      );
    });

    // Manual close with -0 / 0 normalizes cleanly to 0
    fillSixFields({
      symbol: 'NAS100',
      side: 'Sell',
      lots: '1',
      netPnl: '-0',
      result: 'Manual close',
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenNthCalledWith(
        3,
        expect.objectContaining({
          result: 'MANUAL_CLOSE',
          net_pnl: 0,
        })
      );
    });
  });

  it('supports custom strategy selection and validates blank custom strategy', async () => {
    vi.mocked(tradesApi.createManualTrade).mockResolvedValue(
      makeManualTradeResponse({ strategy: 'VWAP Reclaim' })
    );

    renderComponent();

    fillSixFields({
      symbol: 'ETHUSD',
      side: 'Buy',
      lots: '0.5',
      netPnl: '80',
      strategy: '__CUSTOM_STRATEGY__',
      customStrategy: '   ',
      result: 'Trailing SL',
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    expect(screen.getByRole('alert')).toHaveTextContent('Strategy is required.');
    expect(tradesApi.createManualTrade).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Custom strategy/i), {
      target: { value: '  VWAP Reclaim  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenCalledWith(
        expect.objectContaining({
          strategy: 'VWAP Reclaim',
          result: 'TRAILING_SL',
        })
      );
    });
  });

  it('keeps modal open and resets form on Save & add next, then closes on Save Trade', async () => {
    vi.mocked(tradesApi.createManualTrade).mockResolvedValue(makeManualTradeResponse());

    renderComponent();

    await screen.findByRole('option', { name: 'ORB Scalp' });

    fillSixFields({
      symbol: 'XAUUSD',
      side: 'Sell',
      lots: '0.2',
      netPnl: '110',
      strategy: 'ORB Scalp',
      result: 'TP',
    });

    fireEvent.click(screen.getByRole('button', { name: /Save & add next/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          symbol: 'XAUUSD',
          trade_type: 'SELL',
          quantity: 0.2,
          net_pnl: 110,
          strategy: 'ORB Scalp',
          result: 'TP',
        })
      );
      expect(screen.getByLabelText(/Symbol/i)).toHaveValue('');
    });

    expect(useAccountStore.getState().isAddTradeModalOpen).toBe(true);
    expect(screen.getByLabelText(/Lots/i)).toHaveValue('');
    expect(screen.getByLabelText(/Net P&L/i)).toHaveValue('');
    expect(screen.getByRole('combobox', { name: /^Strategy/i })).toHaveValue('radar');

    const sideGroup = screen.getByRole('group', { name: /Side/i });
    expect(within(sideGroup).getByRole('button', { name: /^Buy$/i })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(within(sideGroup).getByRole('button', { name: /^Sell$/i })).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    const resultGroup = screen.getByRole('group', { name: /Result/i });
    expect(within(resultGroup).getByRole('button', { name: /^TP$/i })).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    fillSixFields({
      symbol: 'GBPUSD',
      side: 'Buy',
      lots: '0.3',
      netPnl: '-25',
      result: 'SL',
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    await waitFor(() => {
      expect(tradesApi.createManualTrade).toHaveBeenCalledTimes(2);
      expect(useAccountStore.getState().isAddTradeModalOpen).toBe(false);
    });
  });

  it('turns an amount into a loss without needing a minus key', () => {
    renderComponent();
    const pnl = screen.getByLabelText(/Net P&L/i);
    const loss = screen.getByRole('button', { name: 'Mark as a loss' });

    fireEvent.change(pnl, { target: { value: '450' } });
    fireEvent.click(loss);
    expect(pnl).toHaveValue('-450');
    expect(loss).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(loss);
    expect(pnl).toHaveValue('450');
  });

  it('shows validation errors and preserves entered values when API submission fails', async () => {
    vi.mocked(tradesApi.createManualTrade).mockRejectedValue({
      response: {
        data: {
          error: {
            message: 'Manual entry rejected by server',
          },
        },
      },
    });

    renderComponent();

    // Empty submit fails client validation
    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('Symbol is required.');
    expect(tradesApi.createManualTrade).not.toHaveBeenCalled();

    // Valid values but server rejects
    fillSixFields({
      symbol: 'XAUUSD',
      side: 'Buy',
      lots: '0.1',
      netPnl: '75',
      result: 'TP',
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Trade/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Manual entry rejected by server');
    });

    expect(useAccountStore.getState().isAddTradeModalOpen).toBe(true);
    expect(screen.getByLabelText(/Symbol/i)).toHaveValue('XAUUSD');
    expect(screen.getByLabelText(/Net P&L/i)).toHaveValue('75');

    fireEvent.click(screen.getByRole('button', { name: /Dismiss error/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
