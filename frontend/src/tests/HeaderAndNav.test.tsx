import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppLayout } from '../components/layout/AppLayout';
import { accountsApi } from '../api/accountsApi';
import { analyticsApi } from '../api/analyticsApi';
import { tagsApi } from '../api/tagsApi';
import { useAccountStore } from '../stores/useAccountStore';
import { useToastStore } from '../stores/useToastStore';
import type { Account } from '../types/account';
import type { KPIHUDMetrics } from '../types/analytics';

vi.mock('../api/accountsApi', () => ({
  accountsApi: {
    getAccounts: vi.fn(),
    createAccount: vi.fn(),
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

const testAccounts: Account[] = [
  {
    id: 'acc-1',
    name: 'Main Book',
    broker: 'Test Broker',
    account_number: null,
    currency: 'INR',
    source_timezone: 'Asia/Kolkata',
    initial_balance: null,
    is_active: true,
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
  },
  {
    id: 'acc-2',
    name: 'Second Book',
    broker: 'Legacy USD Book',
    account_number: null,
    currency: 'USD',
    source_timezone: 'UTC',
    initial_balance: 5000,
    is_active: true,
    created_at: '2026-05-02T00:00:00Z',
    updated_at: '2026-05-02T00:00:00Z',
  },
];

const makeSummary = (totalTrades: number): KPIHUDMetrics => ({
  total_trades: totalTrades,
  winning_trades: totalTrades,
  losing_trades: 0,
  breakeven_trades: 0,
  win_rate: totalTrades > 0 ? 100 : 0,
  loss_rate: 0,
  gross_profit: totalTrades * 100,
  gross_loss: 0,
  net_pnl: totalTrades * 100,
  profit_factor: null,
  avg_win: totalTrades > 0 ? 100 : 0,
  avg_loss: 0,
  win_loss_ratio: null,
  expectancy: totalTrades > 0 ? 100 : 0,
  max_drawdown: 0,
  max_drawdown_percentage: null,
  max_win_streak: totalTrades,
  max_loss_streak: 0,
  current_streak: totalTrades,
  best_trade: totalTrades > 0 ? 100 : 0,
  worst_trade: 0,
  avg_duration_seconds: 0,
  starting_balance: null,
  current_equity: null,
  total_return_percentage: null,
  manual_trade_count: totalTrades,
  strategies: ['radar'],
});

describe('Header & AppLayout Navigation', () => {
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
      isAddTradeModalOpen: false,
      isCreateAccountModalOpen: false,
      isCapitalEventsModalOpen: false,
    });

    vi.mocked(accountsApi.getAccounts).mockResolvedValue(testAccounts);
    vi.mocked(tagsApi.getTags).mockResolvedValue([]);
    vi.mocked(analyticsApi.getSummary).mockImplementation(async (params) => {
      const id = typeof params === 'string' ? params : params.account_id;
      return id === 'acc-1' ? makeSummary(28) : makeSummary(3);
    });
  });

  const renderLayout = (activeDestination: 'dashboard' | 'trades' | 'analytics' | 'imports' = 'dashboard') => {
    const onNavigate = vi.fn();
    const utils = render(
      <QueryClientProvider client={queryClient}>
        <AppLayout activeDestination={activeDestination} onNavigate={onNavigate}>
          <div>Main Workspace Content</div>
        </AppLayout>
      </QueryClientProvider>
    );
    return { ...utils, onNavigate };
  };

  it('renders desktop and mobile primary navigation without any sidebar', async () => {
    const { container } = renderLayout();

    expect(container.querySelector('aside')).toBeNull();
    expect(screen.queryByText(/Terminal Core/i)).not.toBeInTheDocument();

    const desktopNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary navigation' });

    for (const nav of [desktopNav, mobileNav]) {
      expect(within(nav).getByRole('button', { name: /^Dashboard$/i })).toBeInTheDocument();
      expect(within(nav).getByRole('button', { name: /^Trades/i })).toBeInTheDocument();
      expect(within(nav).getByRole('button', { name: /^Analytics$/i })).toBeInTheDocument();
      expect(within(nav).getByRole('button', { name: /^Import$/i })).toBeInTheDocument();
      expect(within(nav).queryByRole('button', { name: /^Imports$/i })).not.toBeInTheDocument();
    }

    await waitFor(() => {
      const badges = screen.getAllByTestId('nav-trades-count');
      expect(badges).toHaveLength(2);
      badges.forEach((badge) => expect(badge).toHaveTextContent('28'));
    });
  });

  it('updates account-scoped trade count badge when switching accounts', async () => {
    renderLayout();

    await waitFor(() => {
      screen.getAllByTestId('nav-trades-count').forEach((b) => expect(b).toHaveTextContent('28'));
    });

    expect(screen.queryByRole('button', { name: /trading account book/i })).not.toBeInTheDocument();
    act(() => useAccountStore.getState().setSelectedAccountId('acc-2'));

    await waitFor(() => {
      screen.getAllByTestId('nav-trades-count').forEach((b) => expect(b).toHaveTextContent('3'));
    });
  });

  it('opens Settings from the gear, with no overflow menu', () => {
    const { onNavigate } = renderLayout('dashboard');

    expect(screen.queryByRole('button', { name: 'More navigation menu' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onNavigate).toHaveBeenLastCalledWith('settings', undefined);
  });

  it('marks the current page and navigates from the links', () => {
    const { onNavigate } = renderLayout('trades');
    const nav = screen.getByRole('navigation', { name: 'Primary navigation' });

    expect(within(nav).getByRole('button', { name: /^Trades/ })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(nav).getByRole('button', { name: 'Analytics' }));
    expect(onNavigate).toHaveBeenLastCalledWith('analytics', undefined);
    fireEvent.click(within(nav).getByRole('button', { name: 'Dashboard' }));
    expect(onNavigate).toHaveBeenLastCalledWith('dashboard', { resetOverview: true });
  });

  it('opens Register Trade modal from + Trade and resets dashboard from brand button', async () => {
    const { onNavigate } = renderLayout('trades');

    fireEvent.click(screen.getByRole('button', { name: 'TradePulse — reset to Dashboard overview' }));
    expect(onNavigate).toHaveBeenCalledWith('dashboard', { resetOverview: true });

    fireEvent.click(screen.getByRole('button', { name: 'Add Trade' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Register Trade' })).toBeInTheDocument();
    });
  });

  it('asks for a book first when there is none', async () => {
    useAccountStore.setState({ selectedAccountId: null });
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: 'Add Trade' }));
    expect(useAccountStore.getState().isCreateAccountModalOpen).toBe(true);
    expect(useAccountStore.getState().isAddTradeModalOpen).toBe(false);
  });
});
