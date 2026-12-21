import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { importsApi } from '../api/importsApi';
import { accountsApi } from '../api/accountsApi';
import type { ImportBatch, ImportPreviewResponse } from '../types/import';
import { FileDropzone } from '../components/imports/FileDropzone';
import { IngestionPreviewModal } from '../components/imports/IngestionPreviewModal';
import { ImportHistoryTable } from '../components/imports/ImportHistoryTable';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useToastStore } from '../stores/useToastStore';
import { Plus, AlertCircle, Info, AlertTriangle, Trash2, FileSpreadsheet } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';

export const ImportsView: React.FC = () => {
  const { selectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();

  const [previewData, setPreviewData] = useState<ImportPreviewResponse | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [batchToDelete, setBatchToDelete] = useState<ImportBatch | null>(null);

  const { data: account } = useQuery({
    queryKey: ['account', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getAccount(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const { data: batches = [], isLoading: isBatchesLoading } = useQuery({
    queryKey: ['imports', selectedAccountId],
    queryFn: () => (selectedAccountId ? importsApi.getImportBatches(selectedAccountId) : []),
    enabled: !!selectedAccountId,
  });

  const previewMutation = useMutation({
    mutationFn: (file: File) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return importsApi.previewImport(selectedAccountId, file);
    },
    onSuccess: (data) => {
      setPreviewData(data);
      setIsPreviewOpen(true);
    },
    onError: (err: any) => {
      addToast({
        title: 'Preview Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const commitMutation = useMutation({
    mutationFn: (batchId: string) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return importsApi.commitImport(batchId, selectedAccountId);
    },
    onSuccess: (data) => {
      setIsPreviewOpen(false);
      setPreviewData(null);
      queryClient.invalidateQueries({ queryKey: ['imports', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['account', selectedAccountId] });

      addToast({
        title: 'Import Successful',
        description: `Ingested ${data.imported_count} new trades (${data.skipped_duplicate_count} duplicates skipped).`,
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Commit Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (batch: ImportBatch) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return importsApi.deleteImportBatch(batch.id, selectedAccountId);
    },
    onSuccess: (data) => {
      const filename = batchToDelete?.filename || 'Batch';
      setBatchToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['imports', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['account', selectedAccountId] });

      addToast({
        title: 'Import Rolled Back',
        description: `Batch "${filename}" and its ${data.deleted_trades_count} trades were permanently removed.`,
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Rollback Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  if (!selectedAccountId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-bold text-slate-100">No Account Selected</h2>
          <p className="text-xs text-slate-400">
            Create or select a trading book before importing trade logs.
          </p>
        </div>
        <Button onClick={() => setCreateAccountModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Create Account</span>
        </Button>
      </div>
    );
  }

  const handleFileSelect = (file: File) => {
    previewMutation.mutate(file);
  };

  const handleConfirmCommit = () => {
    if (previewData) {
      commitMutation.mutate(previewData.batch_id);
    }
  };

  const handleConfirmRollback = () => {
    if (batchToDelete) {
      rollbackMutation.mutate(batchToDelete);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E2638]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
              Trade Ingestion Pipeline
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161D2E] text-slate-400 border border-[#1E2638]">
              Target: {account?.name || 'Active Book'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Deterministic multi-stage file upload, normalization, duplicate detection, and persistence
          </p>
        </div>
      </div>

      {/* Pipeline Information Banner */}
      <div className="p-4 rounded-xl bg-[#0F1420] border border-[#1E2638] flex items-start gap-3 text-xs text-slate-300">
        <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="font-semibold text-slate-100 block">
            Institutional Ingestion Guarantee
          </strong>
          <p className="text-slate-400 leading-relaxed">
            All trade records are validated row-by-row before committing. Duplicate ticket IDs are automatically detected and skipped to preserve financial data integrity. Timezones and broker timestamps are normalized using the account's source timezone ({account?.source_timezone || 'UTC'}).
          </p>
        </div>
      </div>

      {/* File Dropzone */}
      <FileDropzone
        onFileSelect={handleFileSelect}
        isLoading={previewMutation.isPending}
      />

      {/* Import History Table */}
      <ImportHistoryTable
        batches={batches}
        isLoading={isBatchesLoading}
        onDeleteBatch={(batch) => setBatchToDelete(batch)}
        deletingBatchId={rollbackMutation.isPending && batchToDelete ? batchToDelete.id : null}
      />

      {/* Ingestion Preview Modal */}
      <IngestionPreviewModal
        preview={previewData}
        isOpen={isPreviewOpen}
        isCommitting={commitMutation.isPending}
        currency={account?.currency || 'USD'}
        onConfirm={handleConfirmCommit}
        onClose={() => {
          setIsPreviewOpen(false);
          setPreviewData(null);
        }}
      />

      {/* Undo Import Confirmation Modal */}
      {batchToDelete && (
        <Modal
          isOpen={!!batchToDelete}
          onClose={() => !rollbackMutation.isPending && setBatchToDelete(null)}
          title="Undo Import Batch"
          size="md"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold text-rose-200">Destructive Rollback Action</span>
                <p className="text-rose-300/90 leading-relaxed">
                  Rolling back this batch will permanently delete all{' '}
                  <strong className="text-white font-mono">{batchToDelete.valid_rows} trades</strong> created by this import, along with their associated annotations and tag mappings.
                </p>
              </div>
            </div>

            <div className="bg-[#0B0E17] p-3 rounded-lg border border-[#1E2638] space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500 font-sans">File Name:</span>
                <span className="font-medium text-slate-200 flex items-center gap-1.5 font-sans">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400" />
                  {batchToDelete.filename}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500 font-sans">Batch ID:</span>
                <span className="text-slate-400 text-[11px] truncate max-w-[200px]">{batchToDelete.id}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500 font-sans">Imported Date:</span>
                <span className="text-slate-400 font-sans text-[11px]">
                  {formatDateTime(batchToDelete.committed_at || batchToDelete.created_at)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-500 font-sans">Trades to Remove:</span>
                <span className="text-rose-400 font-bold">{batchToDelete.valid_rows}</span>
              </div>
            </div>

            <p className="text-xs text-slate-400 italic">
              Note: This action cannot be undone through the UI. If needed, you may re-import the original file later.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1E2638]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBatchToDelete(null)}
                disabled={rollbackMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleConfirmRollback}
                isLoading={rollbackMutation.isPending}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Confirm Rollback
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
