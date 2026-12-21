import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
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

const syntheticAccounts: Account[] = [
  {
    id: 'acc-1',
    name: 'Synthetic Alpha',
    broker: 'Synthetic Broker',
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
    name: 'Synthetic Beta',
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

    vi.mocked(accountsApi.getAccounts).mockResolvedValue(syntheticAccounts);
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

    const picker = screen.getByRole('button', { name: /^Select trading account book/ });
    fireEvent.click(picker);

    const listbox = screen.getByRole('listbox', { name: 'Trading books' });
    expect(within(listbox).getByText('Synthetic Beta')).toBeInTheDocument();
    // Account picker displays INR (₹) even for legacy USD accounts
    expect(within(listbox).getAllByText(/INR \(₹\)/).length).toBe(2);

    fireEvent.click(within(listbox).getByRole('option', { name: /Synthetic Beta/ }));

    await waitFor(() => {
      expect(useAccountStore.getState().selectedAccountId).toBe('acc-2');
      screen.getAllByTestId('nav-trades-count').forEach((b) => expect(b).toHaveTextContent('3'));
    });
  });

  it('opens overflow menu with all six destinations, handles keyboard navigation & Escape, and triggers navigation', () => {
    const { onNavigate } = renderLayout('dashboard');

    const menuButton = screen.getByRole('button', { name: 'More navigation menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuButton);
    expect(menuButton).toHaveAttribute('aria-expanded', 'true');

    const menu = screen.getByRole('menu', { name: 'More views and settings' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items).toHaveLength(6);
    expect(items.map((el) => el.textContent)).toEqual([
      expect.stringContaining('Overview'),
      expect.stringContaining('Performance'),
      expect.stringContaining('P&L Distribution'),
      expect.stringContaining('Recent Trades'),
      expect.stringContaining('Strategies'),
      expect.stringContaining('Settings'),
    ]);

    // Arrow navigation and Escape dismissal restores focus to menu trigger
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(items[5]);
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(menuButton);

    // Select each of the six destinations
    const destinations: Array<[RegExp, string, { resetOverview: boolean } | undefined]> = [
      [/^Overview/i, 'dashboard', { resetOverview: true }],
      [/^Performance/i, 'performance', undefined],
      [/^P&L Distribution/i, 'distribution', undefined],
      [/^Recent Trades/i, 'recent-trades', undefined],
      [/^Strategies/i, 'strategies', undefined],
      [/^Settings/i, 'settings', undefined],
    ];

    for (const [labelRegex, expectedDest, expectedOptions] of destinations) {
      fireEvent.click(menuButton);
      const currentMenu = screen.getByRole('menu', { name: 'More views and settings' });
      fireEvent.click(within(currentMenu).getByRole('menuitem', { name: labelRegex }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(onNavigate).toHaveBeenLastCalledWith(expectedDest, expectedOptions);
    }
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
});
