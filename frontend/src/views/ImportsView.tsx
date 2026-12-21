import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { importsApi } from '../api/importsApi';
import { accountsApi } from '../api/accountsApi';
import type { ImportBatch, ImportCommitResponse, ImportPreviewResponse } from '../types/import';
import { FileDropzone } from '../components/imports/FileDropzone';
import { IngestionPreviewModal } from '../components/imports/IngestionPreviewModal';
import { ImportHistoryTable } from '../components/imports/ImportHistoryTable';
import { PlatformImportGuide } from '../components/imports/PlatformImportGuide';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useToastStore } from '../stores/useToastStore';
import { Plus, AlertCircle, AlertTriangle, Trash2, FileSpreadsheet } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';

export const ImportsView: React.FC = () => {
  const { selectedAccountId, setCreateAccountModalOpen } = useAccountStore();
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
  return <AccountImports key={selectedAccountId} accountId={selectedAccountId} />;
};

const AccountImports: React.FC<{ accountId: string }> = ({ accountId }) => {
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();
  const fileButtonRef = useRef<HTMLButtonElement>(null);
  const activeRequest = useRef<'preview' | 'commit' | null>(null);
  const selectionVersion = useRef(0);

  const [review, setReview] = useState<ImportPreviewResponse | null>(null);
  const [result, setResult] = useState<ImportCommitResponse | null>(null);
  const [batchToDelete, setBatchToDelete] = useState<ImportBatch | null>(null);

  useEffect(() => useAccountStore.subscribe((current, previous) => {
    if (current.selectedAccountId === previous.selectedAccountId) return;
    selectionVersion.current += 1;
    setReview(null);
    setResult(null);
    setBatchToDelete(null);
  }), []);

  const isCurrentSelection = (version: number) =>
    selectionVersion.current === version && useAccountStore.getState().selectedAccountId === accountId;

  const { data: account } = useQuery({
    queryKey: ['account', accountId],
    queryFn: () => accountsApi.getAccount(accountId),
  });

  const { data: batches = [], isLoading: isBatchesLoading } = useQuery({
    queryKey: ['imports', accountId],
    queryFn: () => importsApi.getImportBatches(accountId),
  });

  const previewMutation = useMutation({
    mutationFn: ({ file, accountId: targetId }: { file: File; accountId: string }) =>
      importsApi.previewImport(targetId, file),
    onSettled: () => { activeRequest.current = null; },
  });

  const commitMutation = useMutation({
    mutationFn: ({ batchId, accountId: targetId }: { batchId: string; accountId: string }) =>
      importsApi.commitImport(batchId, targetId),
    onSuccess: (_, { accountId: targetId }) => {
      queryClient.invalidateQueries({ queryKey: ['imports', targetId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['account', targetId] });
    },
    onSettled: () => { activeRequest.current = null; },
  });

  const rollbackMutation = useMutation({
    mutationFn: (batch: ImportBatch) => {
      return importsApi.deleteImportBatch(batch.id, accountId);
    },
    onSuccess: (data) => {
      const filename = batchToDelete?.filename || 'Batch';
      setBatchToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['imports', accountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['account', accountId] });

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

  const handleFileSelect = (file: File) => {
    const version = selectionVersion.current;
    if (!isCurrentSelection(version) || activeRequest.current || previewMutation.isPending || review) return;

    activeRequest.current = 'preview';
    previewMutation.mutate({ file, accountId }, {
      onSuccess: (data) => {
        if (isCurrentSelection(version)) setReview(data);
      },
      onError: (err: any) => {
        if (!isCurrentSelection(version)) return;
        addToast({
          title: 'Preview Failed',
          description: err.response?.data?.error?.message || err.message,
          type: 'error',
        });
      },
    });
  };

  const handleConfirmCommit = () => {
    const version = selectionVersion.current;
    if (!isCurrentSelection(version) || activeRequest.current || commitMutation.isPending) return;
    if (!review || result || review.valid_rows <= 0) return;

    activeRequest.current = 'commit';
    commitMutation.mutate({ batchId: review.batch_id, accountId }, {
      onSuccess: (data) => {
        if (isCurrentSelection(version)) setResult(data);
      },
      onError: (err: any) => {
        if (!isCurrentSelection(version)) return;
        addToast({
          title: 'Commit Failed',
          description: err.response?.data?.error?.message || err.message,
          type: 'error',
        });
      },
    });
  };

  const returnToUpload = () => {
    if (activeRequest.current === 'commit' || commitMutation.isPending) return;
    setReview(null);
    setResult(null);
    fileButtonRef.current?.focus();
  };

  const handleConfirmRollback = () => {
    if (batchToDelete) {
      rollbackMutation.mutate(batchToDelete);
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <header className="space-y-2 border-b border-[#1E2638] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight text-slate-100">Trade Ingestion Pipeline</h1>
          <span className="min-w-0 max-w-full break-words rounded border border-[#1E2638] bg-[#161D2E] px-2 py-0.5 text-xs text-slate-300">
            Target: {account?.name || accountId}
          </span>
        </div>
        <p className="text-sm text-slate-400">
          Manual entry (+ Trade) is the primary workflow today. You can also import closed trades from MT4/MT5 or custom journal .xlsx / .csv exports.
        </p>
      </header>

      <FileDropzone
        onFileSelect={handleFileSelect}
        isLoading={previewMutation.isPending}
        selectButtonRef={fileButtonRef}
      />

      <ImportHistoryTable
        batches={batches}
        isLoading={isBatchesLoading}
        onDeleteBatch={(batch) => setBatchToDelete(batch)}
        deletingBatchId={rollbackMutation.isPending && batchToDelete ? batchToDelete.id : null}
      />

      <PlatformImportGuide />

      <IngestionPreviewModal
        preview={review}
        result={result}
        isOpen={!!review}
        isCommitting={commitMutation.isPending}
        currency="INR"
        accountName={account?.name || accountId}
        sourceTimezone={account?.source_timezone}
        onConfirm={handleConfirmCommit}
        onClose={returnToUpload}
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
