import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { buildTradeQueryParams, tradesApi } from '../api/tradesApi';
import type { TradeFilterState } from '../types/trade';
import { TradeFilterBar } from '../components/journal/TradeFilterBar';
import { TradeTable } from '../components/journal/TradeTable';
import { TradeDetailDrawer } from '../components/journal/TradeDetailDrawer';
import { extractApiErrorMessage } from '../components/journal/manualTradeHelpers';
import { Button } from '../components/ui/Button';
import { useToastStore } from '../stores/useToastStore';
import { Plus, AlertCircle } from 'lucide-react';

interface TradesViewProps {
  selectedTradeId: string | null;
  onSelectTrade: (id: string | null) => void;
  preset?: 'ledger' | 'recent';
}

function createDefaultFilters(accountId: string): TradeFilterState {
  return {
    account_id: accountId,
    page: 1,
    page_size: 25,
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
  preset = 'ledger',
}) => {
  const {
    selectedAccountId,
    setCreateAccountModalOpen,
  } = useAccountStore();
  const { addToast } = useToastStore();
  const [exportingSignature, setExportingSignature] = useState<string | null>(null);

  const [filters, setFilters] = useState<TradeFilterState>(() =>
    createDefaultFilters(selectedAccountId || '')
  );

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
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-bold text-slate-100">No Account Selected</h2>
          <p className="text-xs text-slate-400">
            Select or create a trading book to inspect the trade ledger.
          </p>
        </div>
        <Button onClick={() => setCreateAccountModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Create Account</span>
        </Button>
      </div>
    );
  }

  const currency = 'INR';
  const showExactCount = !isLoading && !isError && hasValidAccountData;

  return (
    <div className="space-y-4">
      {/* Heading (single action row lives in top navigation) */}
      <div className="flex flex-col gap-1 pb-2 border-b border-[#1E2638]">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
            {preset === 'recent' ? 'Recent Trades' : 'Trade Journal'}
          </h1>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638] tabular-nums">
            {showExactCount ? `${totalCount} total records` : '— total records'}
          </span>
        </div>
        <p className="text-xs text-slate-400">
          {preset === 'recent'
            ? 'Most recent closed executions ordered by close time'
            : 'Detailed chronological log of execution records, annotations, and strategy tags'}
        </p>
      </div>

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
          onClose={() => onSelectTrade(null)}
        />
      )}
    </div>
  );
};
