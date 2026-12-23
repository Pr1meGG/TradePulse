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

const sixFieldAndLegacyTrades: Trade[] = [
  {
    id: 'm-1',
    account_id: 'acc-1',
    import_batch_id: null,
    ticket: 'MANUAL-1001',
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
    close_time: '2026-05-01T10:00:00Z',
    close_price: null,
    duration_seconds: null,
    commission: null,
    taxes: null,
    swap: null,
    gross_pnl: null,
    net_pnl: -15.5,
    pnl_percentage: null,
    pips: null,
    created_at: '2026-05-01T10:00:00Z',
    updated_at: '2026-05-01T10:00:00Z',
    tags: [],
    annotation: null,
  },
  {
    id: 'm-2',
    account_id: 'acc-1',
    import_batch_id: null,
    ticket: 'MANUAL-1002',
    source: 'MANUAL',
    result: 'SL',
    strategy: 'ORB Scalp',
    is_progress_eligible: true,
    is_demo: false,
    symbol: 'ETHUSD',
    trade_type: 'SELL',
    quantity: 0.5,
    open_time: null,
    open_price: null,
    stop_loss: null,
    take_profit: null,
    close_time: '2026-05-01T11:00:00Z',
    close_price: null,
    duration_seconds: null,
    commission: null,
    taxes: null,
    swap: null,
    gross_pnl: null,
    net_pnl: 40.0,
    pnl_percentage: null,
    pips: null,
    created_at: '2026-05-01T11:00:00Z',
    updated_at: '2026-05-01T11:00:00Z',
    tags: [],
    annotation: null,
  },
  {
    id: 'm-3',
    account_id: 'acc-1',
    import_batch_id: null,
    ticket: 'MANUAL-1003',
    source: 'MANUAL',
    result: 'TRAILING_SL',
    strategy: 'radar',
    is_progress_eligible: true,
    is_demo: false,
    symbol: 'SOLUSD',
    trade_type: 'BUY',
    quantity: 1,
    open_time: null,
    open_price: null,
    stop_loss: null,
    take_profit: null,
    close_time: '2026-05-01T12:00:00Z',
    close_price: null,
    duration_seconds: null,
    commission: null,
    taxes: null,
    swap: null,
    gross_pnl: null,
    net_pnl: 0,
    pnl_percentage: null,
    pips: null,
    created_at: '2026-05-01T12:00:00Z',
    updated_at: '2026-05-01T12:00:00Z',
    tags: [],
    annotation: null,
  },
  {
    id: 'm-4',
    account_id: 'acc-1',
    import_batch_id: null,
    ticket: 'MANUAL-1004',
    source: 'MANUAL',
    result: 'MANUAL_CLOSE',
    strategy: 'London Fade',
    is_progress_eligible: true,
    is_demo: false,
    symbol: 'GBPUSD',
    trade_type: 'SELL',
    quantity: 0.1,
    open_time: null,
    open_price: null,
    stop_loss: null,
    take_profit: null,
    close_time: '2026-05-01T13:00:00Z',
    close_price: null,
    duration_seconds: null,
    commission: null,
    taxes: null,
    swap: null,
    gross_pnl: null,
    net_pnl: 12.34,
    pnl_percentage: null,
    pips: null,
    created_at: '2026-05-01T13:00:00Z',
    updated_at: '2026-05-01T13:00:00Z',
    tags: [],
    annotation: null,
  },
  {
    id: 'm-legacy',
    account_id: 'acc-1',
    import_batch_id: null,
    ticket: 'MANUAL-LEGACY-1',
    source: 'MANUAL',
    result: 'WIN',
    strategy: null,
    is_progress_eligible: false,
    is_demo: false,
    symbol: null,
    trade_type: null,
    quantity: null,
    open_time: null,
    open_price: null,
    stop_loss: null,
    take_profit: null,
    close_time: '2026-05-01T14:00:00Z',
    close_price: null,
    duration_seconds: null,
    commission: null,
    taxes: null,
    swap: null,
    gross_pnl: null,
    net_pnl: 25.0,
    pnl_percentage: null,
    pips: null,
    created_at: '2026-05-01T14:00:00Z',
    updated_at: '2026-05-01T14:00:00Z',
    tags: [],
    annotation: null,
  },
];

describe('TradeTable Component', () => {
  it('renders trades list with formatting and tags', () => {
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
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSortChange={vi.fn()}
        onSelectTrade={vi.fn()}
      />
    );

    expect(screen.getAllByText('XAUUSD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('EURUSD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('XAUUSD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+₹30.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('-₹29.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Breakout').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unclassified').length).toBeGreaterThan(0);
  });

  it('renders six-field manual exit badges, strategy chips, side, lots, signed P&L, and legacy unclassified placeholders', () => {
    render(
      <TradeTable
        trades={sixFieldAndLegacyTrades}
        totalCount={5}
        currentPage={1}
        pageSize={25}
        sortBy="close_time"
        sortOrder="desc"
        currency="USD"
        isLoading={false}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSortChange={vi.fn()}
        onSelectTrade={vi.fn()}
      />
    );

    // Exit result badges & legacy unclassified
    expect(screen.getAllByText('TP').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SL').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Trailing SL').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Manual close').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unclassified').length).toBeGreaterThan(0);

    // Strategy chips & sides
    expect(screen.getAllByText('radar').length).toBeGreaterThan(0);
    expect(screen.getAllByText('ORB Scalp').length).toBeGreaterThan(0);
    expect(screen.getAllByText('London Fade').length).toBeGreaterThan(0);
    expect(screen.getAllByText('BUY').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SELL').length).toBeGreaterThan(0);

    // Signed P&L including opposite signs and zero in INR en-IN even with legacy currency prop
    expect(screen.getAllByText('-₹15.50').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+₹40.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹0.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+₹12.34').length).toBeGreaterThan(0);
    // A trade without a symbol is listed by its date.
    expect(screen.queryByText('Unspecified Symbol')).not.toBeInTheDocument();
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

    const firstTradeRow = screen.getAllByText('XAUUSD')[0].closest('tr');
    expect(firstTradeRow).not.toBeNull();
    fireEvent.click(firstTradeRow!);
    expect(onSelectTrade).toHaveBeenCalledWith('t-1');

    fireEvent.keyDown(firstTradeRow!, { key: 'Enter' });
    expect(onSelectTrade).toHaveBeenCalledTimes(2);
  });

  it('triggers onSortChange when header is clicked and handles pagination controls', () => {
    const onSortChange = vi.fn();
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <TradeTable
        trades={mockTrades}
        totalCount={60}
        currentPage={2}
        pageSize={25}
        sortBy="close_time"
        sortOrder="desc"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        onSortChange={onSortChange}
        onSelectTrade={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText(/Symbol/i));
    expect(onSortChange).toHaveBeenCalledWith('symbol');

    fireEvent.click(screen.getByRole('button', { name: /Previous page/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '50' } });
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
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

  it('leaves out columns that no trade fills, and brings them back when one does', () => {
    const show = (trades: Trade[]) => (
      <TradeTable
        trades={trades} totalCount={1} currentPage={1} pageSize={25} sortBy="close_time" sortOrder="desc"
        onPageChange={vi.fn()} onPageSizeChange={vi.fn()} onSortChange={vi.fn()} onSelectTrade={vi.fn()}
      />
    );
    const bare = { ...mockTrades[0], symbol: null, quantity: null, strategy: null } as unknown as Trade;
    const { rerender } = render(show([bare]));
    const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent);
    expect(headers()).not.toEqual(expect.arrayContaining(['Symbol']));
    expect(headers()).not.toEqual(expect.arrayContaining(['Lots']));
    expect(headers()).not.toEqual(expect.arrayContaining(['Strategy']));
    expect(headers()).not.toEqual(expect.arrayContaining(['Ticket']));
    rerender(show([bare, mockTrades[1]]));
    expect(headers()).toEqual(expect.arrayContaining(['Symbol', 'Lots']));
  });
});
