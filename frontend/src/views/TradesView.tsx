import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { tradesApi } from '../api/tradesApi';
import type { TradeFilterState } from '../types/trade';
import { TradeFilterBar } from '../components/journal/TradeFilterBar';
import { TradeTable } from '../components/journal/TradeTable';
import { TradeDetailDrawer } from '../components/journal/TradeDetailDrawer';
import { Button } from '../components/ui/Button';
import { useToastStore } from '../stores/useToastStore';
import { Plus, PlusCircle, Wallet, AlertCircle } from 'lucide-react';

interface TradesViewProps {
  selectedTradeId: string | null;
  onSelectTrade: (id: string | null) => void;
}

export const TradesView: React.FC<TradesViewProps> = ({
  selectedTradeId,
  onSelectTrade,
}) => {
  const {
    selectedAccountId,
    setCreateAccountModalOpen,
    setAddTradeModalOpen,
    setCapitalEventsModalOpen,
  } = useAccountStore();
  const { addToast } = useToastStore();
  const [isExporting, setIsExporting] = useState(false);

  const [filters, setFilters] = useState<TradeFilterState>({
    account_id: selectedAccountId || '',
    page: 1,
    page_size: 25,
    sort_by: 'close_time',
    sort_order: 'desc',
  });

  // Keep filters.account_id in sync
  if (selectedAccountId && filters.account_id !== selectedAccountId) {
    setFilters((prev) => ({ ...prev, account_id: selectedAccountId, page: 1 }));
  }

  const { data: account } = useQuery({
    queryKey: ['account', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getAccount(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['trades', selectedAccountId, filters],
    queryFn: () =>
      selectedAccountId
        ? tradesApi.getTrades({ ...filters, account_id: selectedAccountId })
        : { trades: [], totalCount: 0, page: 1, pageSize: 25 },
    enabled: !!selectedAccountId,
  });

  const handleFilterChange = (updates: Partial<TradeFilterState>) => {
    setFilters((prev) => ({ ...prev, ...updates }));
  };

  const handleResetFilters = () => {
    setFilters({
      account_id: selectedAccountId || '',
      page: 1,
      page_size: 25,
      sort_by: 'close_time',
      sort_order: 'desc',
    });
  };

  const handleSortChange = (columnKey: string) => {
    setFilters((prev) => {
      if (prev.sort_by === columnKey) {
        return {
          ...prev,
          sort_order: prev.sort_order === 'asc' ? 'desc' : 'asc',
          page: 1,
        };
      }
      return {
        ...prev,
        sort_by: columnKey,
        sort_order: 'desc',
        page: 1,
      };
    });
  };

  const handleExportCsv = async () => {
    if (!selectedAccountId) return;
    try {
      setIsExporting(true);
      const blob = await tradesApi.exportCsv({
        ...filters,
        account_id: selectedAccountId,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trades_export_${account?.name || 'account'}_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      addToast({
        title: 'Export Complete',
        description: 'CSV file downloaded successfully.',
        type: 'success',
      });
    } catch (err: any) {
      addToast({
        title: 'Export Failed',
        description: err.message || 'Could not export trades.',
        type: 'error',
      });
    } finally {
      setIsExporting(false);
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

  const currency = account?.currency || 'USD';
  const trades = data?.trades || [];
  const totalCount = data?.totalCount || 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E2638]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              Trade Journal
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
              {totalCount} total records
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Detailed chronological log of execution records, annotations, and strategy tags
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setAddTradeModalOpen(true)}
            leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
          >
            Add Trade
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCapitalEventsModalOpen(true)}
            leftIcon={<Wallet className="w-3.5 h-3.5 text-indigo-400" />}
          >
            Capital
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <TradeFilterBar
        accountId={selectedAccountId}
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        isExporting={isExporting}
      />

      {/* Trade Table */}
      <TradeTable
        trades={trades}
        totalCount={totalCount}
        currentPage={filters.page}
        pageSize={filters.page_size}
        sortBy={filters.sort_by}
        sortOrder={filters.sort_order}
        currency={currency}
        isLoading={isLoading}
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
