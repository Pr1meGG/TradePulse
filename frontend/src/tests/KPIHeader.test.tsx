import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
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
    expect(screen.getByText(/₹409\.76 won/)).toBeInTheDocument();
    expect(screen.getByText(/₹308\.36 lost/)).toBeInTheDocument();

    // Win rate sits beside the net result, not in the strip below
    expect(screen.getByRole('heading', { name: 'Win rate' })).toBeInTheDocument();
    expect(screen.getByText('60.7%')).toBeInTheDocument();
    expect(screen.getByText('82 won')).toBeInTheDocument();
    expect(screen.getByText('52 lost')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trailing SL, 3 trades' })).toBeInTheDocument();

    // Verify Profit Factor
    expect(screen.getByText('1.33')).toBeInTheDocument();

    // Verify Expectancy
    expect(screen.getByText('+₹0.75')).toBeInTheDocument();

    // Verify Max Drawdown
    expect(screen.getByText('-₹68.86')).toBeInTheDocument();

    // Verify compact execution summary strip
    expect(screen.getByText('135')).toBeInTheDocument();
    expect(screen.getByText('Best +₹30.00')).toBeInTheDocument();
    expect(screen.getByText('Worst -₹29.00')).toBeInTheDocument();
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

  it('opens the trades behind a result, and only when there are some', () => {
    const onSelectResult = vi.fn();
    render(
      <KPIHeader
        summary={{ ...mockSummary, exit_result_counts: { TP: 4, SL: 0, TRAILING_SL: 1 } }}
        onSelectResult={onSelectResult}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trailing SL, 1 trade' }));
    expect(onSelectResult).toHaveBeenCalledExactlyOnceWith('TRAILING_SL');
    expect(screen.getByRole('button', { name: 'SL, 0 trades' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Unclassified/ })).not.toBeInTheDocument();
  });

  it('shows progress to the first 100 manual trades, then drops it', () => {
    const { rerender } = render(<KPIHeader summary={{ ...mockSummary, manual_trade_count: 72 }} />);
    expect(screen.getByText('72 / 100 manual trades entered')).toBeInTheDocument();
    rerender(<KPIHeader summary={{ ...mockSummary, manual_trade_count: 100 }} />);
    expect(screen.queryByText(/manual trades entered/)).not.toBeInTheDocument();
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
