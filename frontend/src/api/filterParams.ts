import type { TradeFilters } from '../types/trade';

/** The filters as the API reads them. The ledger and every figure send the same ones. */
export type TradeFilterParams = Omit<TradeFilters, 'day'>;

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function normalizeDateParam(value: string | undefined, bound: 'start' | 'end'): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return bound === 'start' ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999999Z`;
  }
  if (bound === 'end' && /^\d{4}-\d{2}-\d{2}T23:59:59\.999Z$/.test(trimmed)) {
    return `${trimmed.slice(0, 10)}T23:59:59.999999Z`;
  }
  return trimmed;
}

export function buildFilterParams(filters: TradeFilters): TradeFilterParams {
  const params: TradeFilterParams = {};
  const startDate = normalizeDateParam(filters.start_date, 'start');
  if (startDate) params.start_date = startDate;
  const endDate = normalizeDateParam(filters.end_date, 'end');
  if (endDate) params.end_date = endDate;
  const symbol = filters.symbol?.trim().toUpperCase();
  if (symbol) params.symbol = symbol;
  if (filters.trade_type === 'BUY' || filters.trade_type === 'SELL') {
    params.trade_type = filters.trade_type;
  }
  if (filters.result) params.result = filters.result;
  const strategy = filters.strategy?.trim();
  if (strategy) params.strategy = strategy;
  const tagId = filters.tag_id?.trim();
  if (tagId) params.tag_id = tagId;
  const search = filters.search?.trim();
  if (search) params.search = search;
  return params;
}
