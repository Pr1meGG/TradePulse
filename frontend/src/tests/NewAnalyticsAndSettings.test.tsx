import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExitResultSummary } from '../components/dashboard/ExitResultSummary';
import { StrategyBreakdownSection } from '../components/analytics/StrategyBreakdownSection';
import { breakEvenRate } from '../components/analytics/WinRing';
import { Scorecard } from '../components/analytics/Scorecard';
import { SettingsView } from '../views/SettingsView';
import { CreateAccountModal } from '../components/account/CreateAccountModal';
import { accountsApi } from '../api/accountsApi';
import { analyticsApi } from '../api/analyticsApi';
import { tagsApi } from '../api/tagsApi';
import { useAccountStore } from '../stores/useAccountStore';
import { useToastStore } from '../stores/useToastStore';
import type { BreakdownItem, KPIHUDMetrics } from '../types/analytics';

vi.mock('../api/analyticsApi', () => ({
  analyticsApi: {
    getBreakdowns: vi.fn(),
  },
}));

vi.mock('../api/accountsApi', () => ({
  accountsApi: {
    getAccount: vi.fn(),
    updateAccount: vi.fn(),
    deleteAccount: vi.fn(),
    createAccount: vi.fn(),
  },
}));

vi.mock('../api/tagsApi', () => ({
  tagsApi: {
    getTags: vi.fn(),
  },
}));

describe('ExitResultSummary, StrategyBreakdownSection, Scorecard, and No-Capital Settings', () => {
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
    useAccountStore.setState({
      selectedAccountId: 'acc-1',
      isCreateAccountModalOpen: false,
    });
  });

  it('renders ExitResultSummary with account-scoped counts, positive SL P&L, and INR en-IN formatting', async () => {
    const resultItems: BreakdownItem[] = [
      {
        key: 'TP',
        label: 'TP',
        total_trades: 13,
        winning_trades: 13,
        losing_trades: 0,
        win_rate: 100,
        net_pnl: 114000,
        gross_profit: 114000,
        gross_loss: 0,
        profit_factor: null,
        avg_trade: 8769.23,
      },
      {
        key: 'SL',
        label: 'SL',
        total_trades: 2,
        winning_trades: 2,
        losing_trades: 0,
        win_rate: 100,
        net_pnl: 1500,
        gross_profit: 1500,
        gross_loss: 0,
        profit_factor: null,
        avg_trade: 750,
      },
      {
        key: 'TRAILING_SL',
        label: 'TRAILING_SL',
        total_trades: 1,
        winning_trades: 1,
        losing_trades: 0,
        win_rate: 100,
        net_pnl: 500,
        gross_profit: 500,
        gross_loss: 0,
        profit_factor: null,
        avg_trade: 500,
      },
      {
        key: 'MANUAL_CLOSE',
        label: 'MANUAL_CLOSE',
        total_trades: 12,
        winning_trades: 0,
        losing_trades: 12,
        win_rate: 0,
        net_pnl: -2650.25,
        gross_profit: 0,
        gross_loss: 2650.25,
        profit_factor: 0,
        avg_trade: -220.85,
      },
    ];
    vi.mocked(analyticsApi.getBreakdowns).mockResolvedValue(resultItems);

    render(
      <QueryClientProvider client={queryClient}>
        <ExitResultSummary accountId="acc-1" currency="USD" />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('+₹1,14,000.00')).toBeInTheDocument();
    });

    expect(analyticsApi.getBreakdowns).toHaveBeenCalledWith('acc-1', 'result', undefined);
    expect(screen.getByText('TP')).toBeInTheDocument();
    expect(screen.getByText('13')).toBeInTheDocument();
    expect(screen.getByText('SL')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('+₹1,500.00')).toBeInTheDocument();
    expect(screen.getByText('Trailing SL')).toBeInTheDocument();
    expect(screen.getByText('+₹500.00')).toBeInTheDocument();
    expect(screen.getByText('Manual Close')).toBeInTheDocument();
    expect(screen.getByText('-₹2,650.25')).toBeInTheDocument();
  });

  it('renders StrategyBreakdownSection in INR en-IN and navigates to Settings for tag management', async () => {
    const strategyItems: BreakdownItem[] = [
      {
        key: 'radar',
        label: 'radar',
        total_trades: 8,
        winning_trades: 8,
        losing_trades: 0,
        win_rate: 100,
        net_pnl: 109250.5,
        gross_profit: 109250.5,
        gross_loss: 0,
        profit_factor: null,
        avg_trade: 13656.31,
      },
      {
        key: 'ORB Scalp',
        label: 'ORB Scalp',
        total_trades: 12,
        winning_trades: 1,
        losing_trades: 11,
        win_rate: 8.33,
        net_pnl: -1950.5,
        gross_profit: 249.5,
        gross_loss: 2200,
        profit_factor: 0.11,
        avg_trade: -162.54,
      },
    ];
    vi.mocked(analyticsApi.getBreakdowns).mockResolvedValue(strategyItems);
    const onManageTags = vi.fn();
    const onOpenTrades = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <StrategyBreakdownSection
          accountId="acc-1"
          currency="USD"
          onManageTags={onManageTags}
          onOpenTrades={onOpenTrades}
        />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('+₹1,09,250.50').length).toBeGreaterThan(0);
    });

    expect(analyticsApi.getBreakdowns).toHaveBeenCalledWith('acc-1', 'strategy', undefined);
    // The strongest is open at first; picking another opens that one.
    expect(screen.getByRole('region', { name: 'radar in detail' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ORB Scalp/ }));
    const detail = screen.getByRole('region', { name: 'ORB Scalp in detail' });
    expect(within(detail).getByText('-₹1,950.50')).toBeInTheDocument();
    fireEvent.click(within(detail).getByRole('button', { name: /See these 12 trades/ }));
    expect(onOpenTrades).toHaveBeenCalledWith({ strategy: 'ORB Scalp' });

    fireEvent.click(screen.getByRole('button', { name: /Manage Tags in Settings/i }));
    expect(onManageTags).toHaveBeenCalledOnce();
  });

  it('renders Scorecard metrics in INR en-IN and handles empty summary', () => {
    const { rerender } = render(
      <Scorecard summary={null} currency="USD" isLoading={false} />
    );
    expect(screen.getByText(/Log a closed trade to see your numbers/i)).toBeInTheDocument();

    const summary: KPIHUDMetrics = {
      total_trades: 1234,
      winning_trades: 700,
      losing_trades: 534,
      breakeven_trades: 0,
      win_rate: 56.73,
      loss_rate: 43.27,
      gross_profit: 250000,
      gross_loss: 136650.25,
      net_pnl: 113349.75,
      profit_factor: 1.83,
      avg_win: 357.14,
      avg_loss: 255.9,
      win_loss_ratio: 1.4,
      expectancy: 91.86,
      max_drawdown: -12000,
      max_drawdown_percentage: null,
      max_win_streak: 7,
      max_loss_streak: 4,
      current_streak: 2,
      best_trade: 102000,
      worst_trade: -4500,
      avg_duration_seconds: 0,
      starting_balance: null,
      current_equity: null,
      total_return_percentage: null,
    };

    rerender(<Scorecard summary={summary} currency="USD" isLoading={false} />);

    expect(screen.getByText('Scorecard')).toBeInTheDocument();
    expect(screen.getByText('+₹1,13,349.75')).toBeInTheDocument();
    expect(screen.getByText('₹2,50,000.00')).toBeInTheDocument();
    expect(screen.getByText('₹1,36,650.25')).toBeInTheDocument();
    expect(screen.getByText('-₹12,000.00')).toBeInTheDocument();
    expect(screen.getByText('+₹1,02,000.00')).toBeInTheDocument();
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });

  it('omits capital/balance inputs from SettingsView and CreateAccountModal and keeps INR (₹) display', async () => {
    vi.mocked(accountsApi.getAccount).mockResolvedValue({
      id: 'acc-1',
      name: 'Older USD book',
      broker: 'Test Broker',
      account_number: null,
      currency: 'USD',
      source_timezone: 'Asia/Kolkata',
      initial_balance: 50000,
      is_active: true,
      created_at: '2026-05-01T00:00:00Z',
      updated_at: '2026-05-01T00:00:00Z',
    });
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);

    render(
      <QueryClientProvider client={queryClient}>
        <SettingsView />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Older USD book')).toBeInTheDocument();
    });

    expect(screen.getByDisplayValue('INR (₹)')).toHaveAttribute('readonly');
    expect(screen.queryByLabelText(/Initial Balance/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Starting Balance/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Manage Capital Added/i)).not.toBeInTheDocument();

    // One section shows at a time.
    fireEvent.click(screen.getByRole('button', { name: 'Import guide' }));
    expect(screen.getByText(/Manual-First & Platform Import Guide/i)).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Older USD book')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tags' }));
    expect(await screen.findByRole('button', { name: 'New Tag' })).toBeInTheDocument();

    useAccountStore.setState({ isCreateAccountModalOpen: true });
    render(
      <QueryClientProvider client={queryClient}>
        <CreateAccountModal />
      </QueryClientProvider>
    );

    expect(screen.getByRole('dialog', { name: 'Create Trading Book' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Initial Balance/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Starting Balance/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/10000/i)).not.toBeInTheDocument();
  });

  it('works out the win rate that breaks even', () => {
    expect(breakEvenRate(300, 100)).toBe(25);
    expect(breakEvenRate(300, -100)).toBe(25);
    expect(breakEvenRate(0, 100)).toBeNull();
  });
});
