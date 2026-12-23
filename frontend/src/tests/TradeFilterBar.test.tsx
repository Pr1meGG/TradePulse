import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { TradeFilterBar } from '../components/journal/TradeFilterBar';
import { tagsApi } from '../api/tagsApi';
import { tradesApi } from '../api/tradesApi';
import type { ResultFilterValue, TradeFilterState } from '../types/trade';

vi.mock('../api/tagsApi', () => ({
  tagsApi: { getTags: vi.fn() },
}));

vi.mock('../api/tradesApi', () => ({
  tradesApi: { getStrategies: vi.fn() },
}));

const baseFilters: TradeFilterState = {
  account_id: 'acc-1',
  page: 4,
  page_size: 25,
  sort_by: 'close_time',
  sort_order: 'desc',
};

function renderBar(filters: TradeFilterState = baseFilters, isExporting = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onFilterChange = vi.fn();
  const onResetFilters = vi.fn();
  const onExportCsv = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <TradeFilterBar
        accountId="acc-1"
        filters={filters}
        onFilterChange={onFilterChange}
        onResetFilters={onResetFilters}
        exportCsv={{ onClick: onExportCsv, isExporting, disabled: false }}
      />
    </QueryClientProvider>,
  );
  return { onFilterChange, onResetFilters, onExportCsv };
}

describe('TradeFilterBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tagsApi.getTags).mockResolvedValue([
      { id: 'tag-1', account_id: 'acc-1', name: 'Playbook A', color: '#10B981' },
      { id: 'tag-other', account_id: 'acc-2', name: 'Other Book Tag', color: '#EF4444' },
    ]);
    vi.mocked(tradesApi.getStrategies).mockResolvedValue([
      'radar',
      '  RADAR ',
      'VWAP Reclaim',
      'ORB Scalp',
    ]);
  });

  it('searches and resets pagination with no Outcome control', () => {
    const { onFilterChange } = renderBar();
    expect(screen.queryByText(/outcome/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search trades'), { target: { value: 'EURUSD' } });
    expect(onFilterChange).toHaveBeenCalledWith({ search: 'EURUSD', page: 1 });
  });

  it('applies inclusive UTC date bounds for custom dates and presets', () => {
    const { onFilterChange } = renderBar({
      ...baseFilters,
      start_date: '2025-02-01T00:00:00.000Z',
      end_date: '2025-02-01T23:59:59.999999Z',
    });

    const datePreset = screen.getByRole('combobox', { name: 'Date range' });
    fireEvent.change(datePreset, { target: { value: '30D' } });
    expect(onFilterChange).toHaveBeenCalledWith({
      page: 1,
      start_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/),
      end_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T23:59:59\.999999Z$/),
    });

    onFilterChange.mockClear();
    fireEvent.change(datePreset, { target: { value: 'ALL' } });
    expect(onFilterChange).toHaveBeenCalledWith({
      start_date: undefined,
      end_date: undefined,
      page: 1,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const fromInput = screen.getByLabelText('From date');
    const toInput = screen.getByLabelText('To date');
    expect(fromInput).toHaveValue('2025-02-01');
    expect(toInput).toHaveValue('2025-02-01');

    onFilterChange.mockClear();
    fireEvent.change(fromInput, { target: { value: '2025-02-03' } });
    expect(onFilterChange).toHaveBeenCalledWith({
      start_date: '2025-02-03T00:00:00.000Z',
      page: 1,
    });

    onFilterChange.mockClear();
    fireEvent.change(toInput, { target: { value: '2025-02-05' } });
    expect(onFilterChange).toHaveBeenCalledWith({
      end_date: '2025-02-05T23:59:59.999999Z',
      page: 1,
    });

    expect(
      screen.getByRole('button', { name: '2025-02-01 – 2025-02-01, remove date range filter' })
    ).toBeVisible();
  });

  it('exercises all Result choices, Side, Strategy, Symbol, and Tag controls', async () => {
    const { onFilterChange } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));

    const resultSelect = screen.getByRole('combobox', { name: 'Result' });
    const resultChoices: ResultFilterValue[] = [
      'TP',
      'SL',
      'TRAILING_SL',
      'MANUAL_CLOSE',
      'UNCLASSIFIED',
    ];
    for (const choice of resultChoices) {
      onFilterChange.mockClear();
      fireEvent.change(resultSelect, { target: { value: choice } });
      expect(onFilterChange).toHaveBeenCalledWith({ result: choice, page: 1 });
    }

    onFilterChange.mockClear();
    fireEvent.change(screen.getByRole('combobox', { name: 'Side' }), { target: { value: 'BUY' } });
    expect(onFilterChange).toHaveBeenCalledWith({ trade_type: 'BUY', page: 1 });

    onFilterChange.mockClear();
    fireEvent.change(screen.getByRole('textbox', { name: 'Symbol' }), { target: { value: 'xauusd' } });
    expect(onFilterChange).toHaveBeenCalledWith({ symbol: 'XAUUSD', page: 1 });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'VWAP Reclaim' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Playbook A' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('option', { name: 'Other Book Tag' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('option', { name: /radar/i })).toHaveLength(1);

    onFilterChange.mockClear();
    fireEvent.change(screen.getByRole('combobox', { name: 'Strategy' }), {
      target: { value: 'VWAP Reclaim' },
    });
    expect(onFilterChange).toHaveBeenCalledWith({ strategy: 'VWAP Reclaim', page: 1 });

    onFilterChange.mockClear();
    fireEvent.change(screen.getByRole('combobox', { name: 'Habit or tag' }), {
      target: { value: 'tag-1' },
    });
    expect(onFilterChange).toHaveBeenCalledWith({ tag_id: 'tag-1', page: 1 });
  });

  it('clears each active filter independently, including an end-only date range', async () => {
    const { onFilterChange } = renderBar({
      ...baseFilters,
      search: 'EUR',
      end_date: '2025-02-01T23:59:59.999999Z',
      trade_type: 'BUY',
      result: 'TP',
      strategy: 'radar',
      tag_id: 'tag-1',
      symbol: 'EURUSD',
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Playbook A, remove tag filter' })
      ).toBeInTheDocument();
    });

    const expected: Array<[string, Partial<TradeFilterState>]> = [
      ['EUR, remove search filter', { search: undefined, page: 1 }],
      ['Through 2025-02-01, remove date range filter', { start_date: undefined, end_date: undefined, page: 1 }],
      ['Long, remove side filter', { trade_type: undefined, page: 1 }],
      ['TP, remove result filter', { result: undefined, page: 1 }],
      ['radar, remove strategy filter', { strategy: undefined, page: 1 }],
      ['Playbook A, remove tag filter', { tag_id: undefined, page: 1 }],
      ['EURUSD, remove symbol filter', { symbol: undefined, page: 1 }],
    ];
    for (const [name, update] of expected) {
      onFilterChange.mockClear();
      fireEvent.click(screen.getByRole('button', { name }));
      expect(onFilterChange).toHaveBeenCalledWith(update);
    }
  });

  it('offers reset and export actions', () => {
    const { onResetFilters, onExportCsv } = renderBar({ ...baseFilters, search: 'EUR' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(onResetFilters).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(onExportCsv).toHaveBeenCalledOnce();
  });

  it('keeps active chips available when filter options are collapsed', () => {
    renderBar({ ...baseFilters, trade_type: 'BUY', result: 'TRAILING_SL' });
    const toggle = screen.getByRole('button', { name: 'Filters' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Long, remove side filter' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Trailing SL, remove result filter' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Side' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: 'Side' })).toHaveValue('BUY');
    expect(screen.getByRole('combobox', { name: 'Result' })).toHaveValue('TRAILING_SL');
  });

  it('disables export while busy', () => {
    renderBar(baseFilters, true);
    expect(screen.getByRole('button', { name: /Exporting/ })).toBeDisabled();
  });
});
