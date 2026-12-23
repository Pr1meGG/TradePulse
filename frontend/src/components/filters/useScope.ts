import { useMemo } from 'react';
import { buildFilterParams, type TradeFilterParams } from '../../api/filterParams';
import { filtersOf, useFilterStore } from '../../stores/useFilterStore';

/**
 * The filters a figure should apply. `key` goes at the end of its query key; it is empty with no
 * filter, so the figure shares its cache with the parts of the app that read the whole book.
 */
export function useScope(accountId: string | null) {
  const filters = useFilterStore((state) => filtersOf(state, accountId));
  return useMemo(() => {
    const built = buildFilterParams(filters);
    const isFiltered = Object.keys(built).length > 0;
    const params: TradeFilterParams | undefined = isFiltered ? built : undefined;
    return { params, isFiltered, key: params ? [params] : [] };
  }, [filters]);
}

/** Keeps the last figures on screen while new ones load, but never another book's. */
export const keepBook =
  (accountId: string | null) =>
  <T>(previous: T | undefined, query?: { queryKey: readonly unknown[] }): T | undefined =>
    query?.queryKey[2] === accountId ? previous : undefined;
