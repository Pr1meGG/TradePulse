import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { buildTradeQueryParams, tradesApi } from '../api/tradesApi';
import type { TradeFilters, TradeFilterState } from '../types/trade';
import { SharedFilterBar } from '../components/filters/SharedFilterBar';
import { TradeTable } from '../components/journal/TradeTable';
import { TradeDetailDrawer } from '../components/journal/TradeDetailDrawer';
import { extractApiErrorMessage } from '../components/journal/manualTradeHelpers';
import { NoAccountState } from '../components/ui/EmptyState';
import { filtersOf, useFilterStore } from '../stores/useFilterStore';
import { useToastStore } from '../stores/useToastStore';

interface TradesViewProps {
  selectedTradeId: string | null;
  onSelectTrade: (id: string | null) => void;
}

/** Room for the list and the open trade side by side. */
const WIDE = '(min-width: 1024px)';
const useIsWide = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia?.(WIDE);
      query?.addEventListener('change', onChange);
      return () => query?.removeEventListener('change', onChange);
    },
    () => window.matchMedia?.(WIDE).matches ?? false
  );

const isPhone = () => window.matchMedia?.('(max-width: 639px)').matches ?? false;

/** How the list is shown. What it shows comes from the shared filters. */
type ListState = Pick<TradeFilterState, 'account_id' | 'page' | 'page_size' | 'sort_by' | 'sort_order'> & {
  /** The filters this page number belongs to. New filters start at page 1. */
  pageOf?: TradeFilters;
};

function createDefaultList(accountId: string): ListState {
  return {
    account_id: accountId,
    page: 1,
    page_size: isPhone() ? 10 : 25,
    sort_by: 'close_time',
    sort_order: 'desc',
  };
}

function sanitizeFilenameSegment(value: string): string {
  const cleaned = value.trim().replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'account';
}

export const TradesView: React.FC<TradesViewProps> = ({
  selectedTradeId,
  onSelectTrade,
}) => {
  const { selectedAccountId } = useAccountStore();
  const { addToast } = useToastStore();
  const [exportingSignature, setExportingSignature] = useState<string | null>(null);

  const shared = useFilterStore((state) => filtersOf(state, selectedAccountId));
  const [list, setList] = useState<ListState>(() => createDefaultList(selectedAccountId || ''));

  const exportAbortRef = useRef<AbortController | null>(null);
  const exportTokenRef = useRef(0);

  const cancelPendingExport = () => {
    exportTokenRef.current += 1;
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    setExportingSignature(null);
  };

  // Derive account-aligned filters synchronously so Account A filters never pair with Account B.
  const activeFilters = useMemo<TradeFilterState>(() => {
    const { pageOf, ...view } =
      selectedAccountId && list.account_id === selectedAccountId
        ? list
        : createDefaultList(selectedAccountId || '');
    return { ...view, ...shared, page: pageOf === shared ? view.page : 1 };
  }, [selectedAccountId, list, shared]);

  // Shared canonical parameter payload for GET /trades; the export drops its page.
  const requestParams = useMemo(
    () => (selectedAccountId ? buildTradeQueryParams(activeFilters) : null),
    [selectedAccountId, activeFilters]
  );

  const { data: account } = useQuery({
    queryKey: ['account', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getAccount(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const activeAccount = account && account.id === selectedAccountId ? account : null;

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['trades', 'list', selectedAccountId, requestParams],
    queryFn: async ({ signal }) => {
      if (!requestParams) {
        return { trades: [], totalCount: 0, page: 1, pageSize: 25 };
      }
      const result = await tradesApi.getTrades(requestParams, signal);
      const maxPage = Math.max(1, Math.ceil(result.totalCount / requestParams.page_size));
      if (result.totalCount > 0 && requestParams.page > maxPage) {
        return tradesApi.getTrades({ ...requestParams, page: maxPage }, signal);
      }
      return result;
    },
    enabled: !!selectedAccountId && !!requestParams,
  });

  const isListPending = isLoading || isFetching;
  const hasValidAccountData =
    !!selectedAccountId &&
    !!data &&
    data.trades.every((trade) => trade.account_id === selectedAccountId);

  const trades =
    selectedAccountId && data && !isLoading && !isError && hasValidAccountData
      ? data.trades
      : [];
  const totalCount =
    selectedAccountId && data && !isLoading && !isError && hasValidAccountData
      ? data.totalCount
      : 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / activeFilters.page_size));
  const effectivePage =
    !isLoading && !isError && hasValidAccountData
      ? Math.min(activeFilters.page, totalPages)
      : activeFilters.page;

  // The file holds every match, so turning a page changes nothing about it.
  const exportRequestParams = useMemo(() => {
    if (!requestParams) return null;
    const { page: _page, page_size: _pageSize, ...rest } = requestParams;
    return rest;
  }, [requestParams]);

  const requestSignature = useMemo(
    () => (exportRequestParams ? JSON.stringify(exportRequestParams) : ''),
    [exportRequestParams]
  );

  const isExporting =
    exportingSignature !== null && exportingSignature === requestSignature;

  // Abort any in-flight export when query parameters change or on unmount.
  useEffect(() => {
    return () => {
      exportTokenRef.current += 1;
      exportAbortRef.current?.abort();
      exportAbortRef.current = null;
    };
  }, [requestSignature]);

  const errorMessage = isError
    ? extractApiErrorMessage(error, 'Failed to load trades ledger.')
    : null;

  const isExportBlocked =
    !selectedAccountId ||
    !exportRequestParams ||
    isListPending ||
    isError ||
    !hasValidAccountData ||
    isExporting;

  const updateList = (updates: Partial<ListState>) => {
    if (!selectedAccountId) return;
    cancelPendingExport();
    setList((prev) => ({
      ...(prev.account_id === selectedAccountId ? prev : createDefaultList(selectedAccountId)),
      ...updates,
      pageOf: shared,
    }));
  };

  // Step through the ledger from the open trade, turning the page at its ends.
  const [stepOnto, setStepOnto] = useState<'first' | 'last' | null>(null);
  useEffect(() => {
    // A failed page load must not leave a pending step that fires on a later fetch.
    if (stepOnto && isError) {
      setStepOnto(null);
      return;
    }
    if (!stepOnto || isFetching || trades.length === 0) return;
    onSelectTrade((stepOnto === 'first' ? trades[0] : trades[trades.length - 1]).id);
    setStepOnto(null);
  }, [stepOnto, isFetching, isError, trades, onSelectTrade]);

  const position = trades.findIndex((trade) => trade.id === selectedTradeId);
  const stepTo = (by: 1 | -1) => {
    if (position < 0 || isFetching) return undefined;
    const neighbour = trades[position + by];
    if (neighbour) return () => onSelectTrade(neighbour.id);
    const page = effectivePage + by;
    if (page < 1 || page > totalPages) return undefined;
    return () => {
      updateList({ page });
      setStepOnto(by === 1 ? 'first' : 'last');
    };
  };

  // Up and down walk the list while a trade is open beside it.
  const isWide = useIsWide();
  const isSplit = isWide && !!selectedTradeId;
  const isEditingRef = useRef(false);
  const setIsEditing = useCallback((isEditing: boolean) => {
    isEditingRef.current = isEditing;
  }, []);
  const stepRef = useRef(stepTo);
  useEffect(() => {
    stepRef.current = stepTo;
  });
  useEffect(() => {
    if (!isSplit) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      const target = event.target as HTMLElement;
      if (!by || event.metaKey || event.ctrlKey || event.altKey) return;
      // Stepping remounts the drawer, which would throw away an open edit.
      if (isEditingRef.current) return;
      if (target.closest?.('input, textarea, select, form') || document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      stepRef.current(by)?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSplit]);

  const handleSortChange = (columnKey: string) => {
    const { sort_by, sort_order } = activeFilters;
    updateList({
      sort_by: columnKey,
      sort_order: sort_by === columnKey && sort_order === 'desc' ? 'asc' : 'desc',
      page: 1,
    });
  };

  const handleExportCsv = async () => {
    if (isExportBlocked || !selectedAccountId || !exportRequestParams) return;

    const exportAccountId = selectedAccountId;
    const exportAccountLabel = activeAccount?.name || exportAccountId;
    const exportCount = totalCount;
    const exportParams = { ...exportRequestParams };
    const exportSignature = requestSignature;
    const token = exportTokenRef.current + 1;
    exportTokenRef.current = token;

    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      setExportingSignature(exportSignature);
      const blob = await tradesApi.exportCsv(exportParams, controller.signal);

      // Guard against account switch, filter/sort change, or unmount while in flight.
      if (
        controller.signal.aborted ||
        exportTokenRef.current !== token ||
        useAccountStore.getState().selectedAccountId !== exportAccountId
      ) {
        return;
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trades_export_${sanitizeFilenameSegment(exportAccountLabel)}_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      addToast({
        title: `${exportCount} ${exportCount === 1 ? 'trade' : 'trades'} exported`,
        description: 'Every trade that matches your filters is in the file.',
        type: 'success',
      });
    } catch (err: unknown) {
      if (
        controller.signal.aborted ||
        axios.isCancel(err) ||
        exportTokenRef.current !== token ||
        useAccountStore.getState().selectedAccountId !== exportAccountId
      ) {
        return;
      }
      addToast({
        title: 'Not exported',
        description: extractApiErrorMessage(err, 'Could not export trades.'),
        type: 'error',
      });
    } finally {
      if (exportTokenRef.current === token) {
        exportAbortRef.current = null;
        setExportingSignature((prev) => (prev === exportSignature ? null : prev));
      }
    }
  };

  if (!selectedAccountId) {
    return <NoAccountState description="The ledger lists every closed trade in one book." />;
  }

  const currency = 'INR';
  const showExactCount = !isLoading && !isError && hasValidAccountData;

  return (
    <div className="page">
      <SharedFilterBar
        accountId={selectedAccountId}
        title="Trades"
        note={
          <p className="num whitespace-nowrap text-sm text-muted lg:text-xs" aria-live="polite">
            {showExactCount ? `${totalCount} total records` : '— total records'}
          </p>
        }
        exportCsv={{ onClick: handleExportCsv, isExporting, disabled: isExportBlocked }}
      />

      <div className={isSplit ? 'flex min-w-0 gap-4 max-lg:contents fit:min-h-0 fit:flex-1' : 'contents'}>
      <TradeTable
        compact={isSplit}
        selectedId={selectedTradeId}
        trades={trades}
        totalCount={totalCount}
        currentPage={effectivePage}
        pageSize={activeFilters.page_size}
        sortBy={activeFilters.sort_by}
        sortOrder={activeFilters.sort_order}
        currency={currency}
        isLoading={isLoading}
        isFetching={isFetching}
        error={errorMessage}
        onRetry={() => {
          void refetch();
        }}
        onPageChange={(p) => updateList({ page: p })}
        onPageSizeChange={(s) => updateList({ page_size: s, page: 1 })}
        onSortChange={handleSortChange}
        onSelectTrade={(id) => {
          if (id === selectedTradeId) return;
          if (isEditingRef.current) {
            addToast({
              title: 'You are editing a trade',
              description: 'Save or cancel your changes first.',
              type: 'info',
            });
            return;
          }
          onSelectTrade(id);
        }}
      />

      {selectedTradeId && (
        <TradeDetailDrawer
          key={isSplit ? selectedTradeId : 'drawer'}
          docked={isSplit}
          onEditingChange={setIsEditing}
          tradeId={selectedTradeId}
          accountId={selectedAccountId}
          currency={currency}
          onClose={() => {
            setStepOnto(null);
            onSelectTrade(null);
          }}
          onPrevious={stepTo(-1)}
          onNext={stepTo(1)}
        />
      )}
      </div>
    </div>
  );
};
