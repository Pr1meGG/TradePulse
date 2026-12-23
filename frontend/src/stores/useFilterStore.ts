import { create } from 'zustand';
import type { TradeFilters } from '../types/trade';

const KEYS = [
  'start_date',
  'end_date',
  'day',
  'symbol',
  'trade_type',
  'result',
  'strategy',
  'tag_id',
  'search',
] as const satisfies ReadonlyArray<keyof TradeFilters>;

/** One object for "nothing chosen", so it can be compared by reference. */
const NONE: TradeFilters = Object.freeze({});

/** Keeps the filters that hold a value and drops anything else, such as a page number. */
const clean = (filters: TradeFilters): TradeFilters => {
  const kept = Object.fromEntries(
    KEYS.filter((key) => filters[key]).map((key) => [key, filters[key]])
  ) as TradeFilters;
  return Object.keys(kept).length > 0 ? kept : NONE;
};

interface FilterState {
  accountId: string | null;
  filters: TradeFilters;
  /**
   * What a tap on a chart opened the ledger with: the filters plus the thing tapped.
   * It goes when he leaves the ledger, unless he changed a filter there.
   */
  drill: TradeFilters | null;
  change: (accountId: string, updates: TradeFilters) => void;
  reset: (accountId: string) => void;
  openDrill: (accountId: string, extra: TradeFilters) => void;
  endDrill: () => void;
}

/** The filters in force for a book. One book's choices never apply to another. */
export const filtersOf = (state: FilterState, accountId: string | null): TradeFilters =>
  accountId && state.accountId === accountId ? (state.drill ?? state.filters) : NONE;

/** Shared by the dashboard, ledger and analytics. Not saved: a reload starts with every trade. */
export const useFilterStore = create<FilterState>((set) => ({
  accountId: null,
  filters: NONE,
  drill: null,
  change: (accountId, updates) =>
    set((state) => ({
      accountId,
      filters: clean({ ...filtersOf(state, accountId), ...updates }),
      drill: null,
    })),
  reset: (accountId) => set({ accountId, filters: NONE, drill: null }),
  openDrill: (accountId, extra) =>
    set((state) => ({
      accountId,
      filters: state.accountId === accountId ? state.filters : NONE,
      drill: clean({ ...filtersOf(state, accountId), ...extra }),
    })),
  endDrill: () => set({ drill: null }),
}));
