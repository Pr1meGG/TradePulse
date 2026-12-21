import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TradeTable } from '../components/journal/TradeTable';
import type { Trade } from '../types/trade';

const mockTrades: Trade[] = [
  {
    id: 't-1',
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
    swap: 0,
    gross_pnl: 30.5,
    net_pnl: 30.0,
    pnl_percentage: null,
    pips: 30.0,
    created_at: '2025-05-14T11:30:00Z',
    updated_at: '2025-05-14T11:30:00Z',
    tags: [{ id: 'tag-1', name: 'Breakout', color: '#3B82F6' }],
    annotation: {
      notes: 'Followed breakout plan cleanly',
      mistake_category: null,
      rating: 5,
      updated_at: '2025-05-14T11:30:00Z',
    },
  },
  {
    id: 't-2',
    account_id: 'acc-1',
    import_batch_id: 'b-1',
    ticket: '41049581',
    source: 'IMPORT',
    result: 'LOSS',
    symbol: 'EURUSD',
    trade_type: 'SELL',
    quantity: 0.2,
    open_time: '2025-05-15T08:00:00Z',
    open_price: 1.085,
    stop_loss: 1.09,
    take_profit: 1.075,
    close_time: '2025-05-15T09:00:00Z',
    close_price: 1.0879,
    duration_seconds: 3600,
    commission: -1.0,
    taxes: 0,
    swap: 0,
    gross_pnl: -28.0,
    net_pnl: -29.0,
    pnl_percentage: null,
    pips: -29.0,
    created_at: '2025-05-15T09:00:00Z',
    updated_at: '2025-05-15T09:00:00Z',
    tags: [],
    annotation: null,
  },
];

describe('TradeTable Component', () => {
  it('renders trades list with formatting and tags', () => {
    const onSelectTrade = vi.fn();
    const onSortChange = vi.fn();
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <TradeTable
        trades={mockTrades}
        totalCount={2}
        currentPage={1}
        pageSize={25}
        sortBy="close_time"
        sortOrder="desc"
        currency="USD"
        isLoading={false}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        onSortChange={onSortChange}
        onSelectTrade={onSelectTrade}
      />
    );

    // Verify symbols and tickets rendered (getAllByText since mobile view also renders them)
    expect(screen.getAllByText('XAUUSD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('EURUSD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('42095368').length).toBeGreaterThan(0);

    // Verify P&L formatted with colors
    expect(screen.getAllByText('+$30.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('-$29.00').length).toBeGreaterThan(0);

    // Verify Tag rendered
    expect(screen.getAllByText('Breakout').length).toBeGreaterThan(0);
  });

  it('triggers onSelectTrade when a row is clicked', () => {
    const onSelectTrade = vi.fn();

    render(
      <TradeTable
        trades={mockTrades}
        totalCount={2}
        currentPage={1}
        pageSize={25}
        sortBy="close_time"
        sortOrder="desc"
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSortChange={vi.fn()}
        onSelectTrade={onSelectTrade}
      />
    );

    const firstTradeRow = screen.getAllByText('42095368')[0].closest('tr');
    if (firstTradeRow) {
      fireEvent.click(firstTradeRow);
      expect(onSelectTrade).toHaveBeenCalledWith('t-1');
    }
  });

  it('triggers onSortChange when header is clicked', () => {
    const onSortChange = vi.fn();

    render(
      <TradeTable
        trades={mockTrades}
        totalCount={2}
        currentPage={1}
        pageSize={25}
        sortBy="close_time"
        sortOrder="desc"
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSortChange={onSortChange}
        onSelectTrade={vi.fn()}
      />
    );

    const symbolHeader = screen.getByText(/Symbol/i);
    fireEvent.click(symbolHeader);
    expect(onSortChange).toHaveBeenCalledWith('symbol');
  });

  it('displays empty state when no trades exist', () => {
    render(
      <TradeTable
        trades={[]}
        totalCount={0}
        currentPage={1}
        pageSize={25}
        sortBy="close_time"
        sortOrder="desc"
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSortChange={vi.fn()}
        onSelectTrade={vi.fn()}
      />
    );

    expect(screen.getByText(/No matching trade records found/i)).toBeInTheDocument();
  });
});
