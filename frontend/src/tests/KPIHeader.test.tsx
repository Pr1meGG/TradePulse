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
};

describe('KPIHeader Component', () => {
  it('renders core financial metrics in INR en-IN even when legacy currency is passed', () => {
    render(
      <KPIHeader
        summary={{
          ...mockSummary,
          net_pnl: 123456.78,
          trailing_sl_trades: 3,
        }}
        currency="USD"
        hasStartingBalance={false}
        isLoading={false}
      />
    );

    // Verify Net Realized P&L in INR en-IN grouping
    expect(screen.getByText('+₹1,23,456.78')).toBeInTheDocument();
    expect(screen.getByText(/GP: ₹409\.76/)).toBeInTheDocument();
    expect(screen.getByText(/GL: ₹308\.36/)).toBeInTheDocument();

    // Verify Win Rate & TSL badge
    expect(screen.getByText('60.7%')).toBeInTheDocument();
    expect(screen.getByText('82W')).toBeInTheDocument();
    expect(screen.getByText('52L')).toBeInTheDocument();
    expect(screen.getByText('3TSL')).toBeInTheDocument();

    // Verify Profit Factor
    expect(screen.getByText('1.33')).toBeInTheDocument();

    // Verify Expectancy
    expect(screen.getByText('+₹0.75')).toBeInTheDocument();

    // Verify Max Drawdown
    expect(screen.getByText('-₹68.86')).toBeInTheDocument();

    // Verify compact execution summary strip
    expect(screen.getByText('135')).toBeInTheDocument();
    expect(screen.getByText('+₹30.00')).toBeInTheDocument();
    expect(screen.getByText('-₹29.00')).toBeInTheDocument();
    expect(screen.getByText('Display: INR (₹) · en-IN')).toBeInTheDocument();
  });

  it('omits capital balance, initial balance, and return % UI even if legacy summary fields exist', () => {
    const summaryWithBalance: AnalyticsSummary = {
      ...mockSummary,
      starting_balance: 10000,
      current_equity: 10101.4,
      total_return_percentage: 1.014,
    };

    render(
      <KPIHeader
        summary={summaryWithBalance}
        currency="USD"
        hasStartingBalance={true}
        isLoading={false}
      />
    );

    expect(screen.getByText('+₹101.40')).toBeInTheDocument();
    expect(screen.queryByText(/Not Configured/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Set initial balance/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Return %/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹10,101\.40/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Start:/i)).not.toBeInTheDocument();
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
