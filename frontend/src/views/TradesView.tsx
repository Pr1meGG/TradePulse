import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { buildTradeQueryParams, tradesApi } from '../api/tradesApi';
import type { LedgerFilter, TradeFilterState } from '../types/trade';
import { TradeFilterBar } from '../components/journal/TradeFilterBar';
import { TradeTable } from '../components/journal/TradeTable';
import { TradeDetailDrawer } from '../components/journal/TradeDetailDrawer';
import { extractApiErrorMessage } from '../components/journal/manualTradeHelpers';
import { NoAccountState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { useToastStore } from '../stores/useToastStore';

interface TradesViewProps {
  selectedTradeId: string | null;
  onSelectTrade: (id: string | null) => void;
  initialFilter?: LedgerFilter & Pick<TradeFilterState, 'start_date' | 'end_date'>;
}

const isPhone = () => window.matchMedia?.('(max-width: 639px)').matches ?? false;

function createDefaultFilters(accountId: string): TradeFilterState {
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
  initialFilter,
}) => {
  const { selectedAccountId } = useAccountStore();
  const { addToast } = useToastStore();
  const [exportingSignature, setExportingSignature] = useState<string | null>(null);

  const [filters, setFilters] = useState<TradeFilterState>(() => ({
    ...createDefaultFilters(selectedAccountId || ''),
    ...initialFilter,
  }));

  const exportAbortRef = useRef<AbortController | null>(null);
  const exportTokenRef = useRef(0);

  const cancelPendingExport = () => {
    exportTokenRef.current += 1;
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    setExportingSignature(null);
  };

  // Derive account-aligned filters synchronously so Account A filters never pair with Account B.
  const activeFilters = useMemo<TradeFilterState>(
    () =>
      selectedAccountId && filters.account_id === selectedAccountId
        ? filters
        : createDefaultFilters(selectedAccountId || ''),
    [selectedAccountId, filters]
  );

  // Shared canonical parameter payload wired identically to GET /trades and GET /trades/export.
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

  const exportRequestParams = useMemo(
    () => (requestParams ? { ...requestParams, page: effectivePage } : null),
    [requestParams, effectivePage]
  );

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

  const handleFilterChange = (updates: Partial<TradeFilterState>) => {
    if (!selectedAccountId) return;
    cancelPendingExport();
    setFilters((prev) => {
      const base =
        prev.account_id === selectedAccountId
          ? prev
          : createDefaultFilters(selectedAccountId);
      return {
        ...base,
        ...updates,
        account_id: selectedAccountId,
      };
    });
  };

  const handleResetFilters = () => {
    if (!selectedAccountId) return;
    cancelPendingExport();
    setFilters(createDefaultFilters(selectedAccountId));
  };

  // Step through the ledger from the open trade, turning the page at its ends.
  const [stepOnto, setStepOnto] = useState<'first' | 'last' | null>(null);
  useEffect(() => {
    if (!stepOnto || isFetching || trades.length === 0) return;
    onSelectTrade((stepOnto === 'first' ? trades[0] : trades[trades.length - 1]).id);
    setStepOnto(null);
  }, [stepOnto, isFetching, trades, onSelectTrade]);

  const position = trades.findIndex((trade) => trade.id === selectedTradeId);
  const stepTo = (by: 1 | -1) => {
    if (position < 0 || isFetching) return undefined;
    const neighbour = trades[position + by];
    if (neighbour) return () => onSelectTrade(neighbour.id);
    const page = effectivePage + by;
    if (page < 1 || page > totalPages) return undefined;
    return () => {
      handleFilterChange({ page });
      setStepOnto(by === 1 ? 'first' : 'last');
    };
  };

  const handleSortChange = (columnKey: string) => {
    if (!selectedAccountId) return;
    cancelPendingExport();
    setFilters((prev) => {
      const base =
        prev.account_id === selectedAccountId
          ? prev
          : createDefaultFilters(selectedAccountId);
      if (base.sort_by === columnKey) {
        return {
          ...base,
          sort_order: base.sort_order === 'asc' ? 'desc' : 'asc',
          page: 1,
        };
      }
      return {
        ...base,
        sort_by: columnKey,
        sort_order: 'desc',
        page: 1,
      };
    });
  };

  const handleExportCsv = async () => {
    if (isExportBlocked || !selectedAccountId || !exportRequestParams) return;

    const exportAccountId = selectedAccountId;
    const exportAccountLabel = activeAccount?.name || exportAccountId;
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

      // Guard against account switch, filter/page/sort change, or unmount while in flight.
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
      a.download = `trades_export_${sanitizeFilenameSegment(exportAccountLabel)}_page${exportParams.page}_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      addToast({
        title: 'Export Complete',
        description: 'CSV file downloaded for the current visible page.',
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
        title: 'Export Failed',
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
      <PageHeader title="Trades">
        <p className="num text-sm text-muted" aria-live="polite">
          {showExactCount ? `${totalCount} total records` : '— total records'}
        </p>
      </PageHeader>

      {/* Filter Bar */}
      <TradeFilterBar
        key={selectedAccountId}
        accountId={selectedAccountId}
        filters={activeFilters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        isExporting={isExporting}
        exportDisabled={isExportBlocked}
      />

      {/* Trade Table */}
      <TradeTable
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
        onPageChange={(p) => handleFilterChange({ page: p })}
        onPageSizeChange={(s) => handleFilterChange({ page_size: s, page: 1 })}
        onSortChange={handleSortChange}
        onSelectTrade={(id) => onSelectTrade(id)}
      />

      {/* Slide-over Detail Drawer */}
      {selectedTradeId && (
        <TradeDetailDrawer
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
  );
};
