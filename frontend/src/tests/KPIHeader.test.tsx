import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { KPIHeader } from '../components/dashboard/KPIHeader';
import type { AnalyticsSummary } from '../types/analytics';

const mockSummary: AnalyticsSummary = {
  total_trades: 135,
  winning_trades: 82,
  losing_trades: 52,
  breakeven_trades: 1,
  win_rate: 60.7407,
  loss_rate: 38.5185,
  gross_profit: 409.76,
  gross_loss: 308.36,
  net_pnl: 101.4,
  profit_factor: 1.328836,
  avg_win: 4.99707,
  avg_loss: 5.93,
  win_loss_ratio: 0.842677,
  expectancy: 0.7511,
  max_drawdown: -68.86,
  max_drawdown_percentage: null,
  max_win_streak: 8,
  max_loss_streak: 5,
  current_streak: 1,
  best_trade: 30.0,
  worst_trade: -29.0,
  avg_duration_seconds: 3600,
  starting_balance: null,
  current_equity: null,
  total_return_percentage: null,
  initial_balance: null,
  current_balance: null,
  total_return_pct: null,
};

describe('KPIHeader Component', () => {
  it('renders core financial metrics correctly', () => {
    render(
      <KPIHeader
        summary={mockSummary}
        currency="USD"
        hasStartingBalance={false}
        isLoading={false}
      />
    );

    // Verify Net Realized P&L
    expect(screen.getByText('+$101.40')).toBeInTheDocument();

    // Verify Win Rate
    expect(screen.getByText('60.7%')).toBeInTheDocument();
    expect(screen.getByText('82W')).toBeInTheDocument();
    expect(screen.getByText('52L')).toBeInTheDocument();

    // Verify Profit Factor
    expect(screen.getByText('1.33')).toBeInTheDocument();

    // Verify Expectancy
    expect(screen.getByText('+$0.75')).toBeInTheDocument();

    // Verify Max Drawdown
    expect(screen.getByText('-$68.86')).toBeInTheDocument();
  });

  it('renders explicit notice when initial balance is not configured', () => {
    render(
      <KPIHeader
        summary={mockSummary}
        currency="USD"
        hasStartingBalance={false}
        isLoading={false}
      />
    );

    expect(screen.getByText('Not Configured')).toBeInTheDocument();
    expect(screen.getByText(/Set initial balance in settings to enable return %/i)).toBeInTheDocument();
  });

  it('renders balance and return % when starting balance is configured', () => {
    const summaryWithBalance: AnalyticsSummary = {
      ...mockSummary,
      initial_balance: 10000,
      current_balance: 10101.4,
      total_return_pct: 1.014,
    };

    render(
      <KPIHeader
        summary={summaryWithBalance}
        currency="USD"
        hasStartingBalance={true}
        isLoading={false}
      />
    );

    expect(screen.getByText('$10,101.40')).toBeInTheDocument();
    expect(screen.getByText('+1.0%')).toBeInTheDocument();
    expect(screen.getByText(/Start: \$10,000\.00/i)).toBeInTheDocument();
  });

  it('renders skeleton loading state when isLoading is true', () => {
    const { container } = render(
      <KPIHeader
        summary={null}
        currency="USD"
        hasStartingBalance={false}
        isLoading={true}
      />
    );

    expect(container.getElementsByClassName('animate-pulse').length).toBeGreaterThan(0);
  });
});
