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
import { NoAccountState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { Notice } from '../components/ui/Notice';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { useSession } from '../components/session/useSession';
import { useToastStore } from '../stores/useToastStore';
import { formatDateTime } from '../utils/formatters';

const PANELS = [
  { id: 'history', label: 'Import history' },
  { id: 'guide', label: 'How to export a file' },
] as const;

export const ImportsView: React.FC = () => {
  const selectedAccountId = useAccountStore((state) => state.selectedAccountId);
  if (!selectedAccountId) {
    return <NoAccountState description="Imports are saved to a book, so you need one before you upload a file." />;
  }
  return <AccountImports key={selectedAccountId} accountId={selectedAccountId} />;
};

const AccountImports: React.FC<{ accountId: string }> = ({ accountId }) => {
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();
  const fileButtonRef = useRef<HTMLButtonElement>(null);
  const activeRequest = useRef<'preview' | 'commit' | null>(null);
  const selectionVersion = useRef(0);

  const [panel, setPanel] = useState<(typeof PANELS)[number]['id']>('history');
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

  const maxUploadBytes = useSession()?.max_upload_bytes;
  const { data: account } = useQuery({
    queryKey: ['account', accountId],
    queryFn: () => accountsApi.getAccount(accountId),
  });

  const { data: batches = [], isLoading: isBatchesLoading, isError: isBatchesError, refetch: refetchBatches } = useQuery({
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
        title: 'Import undone',
        description: `Batch "${filename}" and its ${data.deleted_trades_count} trades were removed.`,
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Import not undone',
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
          title: 'File could not be read',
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
          title: 'Trades not imported',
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
    <div className="page">
      <PageHeader
        title="Import"
        description={
          <>
            Bring closed trades into <strong className="font-semibold text-ink">{account?.name || 'this book'}</strong> from
            MT4, MT5 or your own journal sheet. You review every file before anything is saved.
          </>
        }
      />

      <FileDropzone
          maxBytes={maxUploadBytes}
        onFileSelect={handleFileSelect}
        isLoading={previewMutation.isPending}
        selectButtonRef={fileButtonRef}
      />

      <div>
        <Tabs label="Below the upload box" options={PANELS} value={panel} onChange={setPanel} />
      </div>
      <div key={panel} className="panel enter-rise">
        {panel === 'history' ? (
          <ImportHistoryTable
          isError={isBatchesError}
          onRetry={() => void refetchBatches()}
            batches={batches}
            isLoading={isBatchesLoading}
            onDeleteBatch={(batch) => setBatchToDelete(batch)}
            deletingBatchId={rollbackMutation.isPending && batchToDelete ? batchToDelete.id : null}
          />
        ) : (
          <PlatformImportGuide />
        )}
      </div>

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
          <Notice tone="loss" title="Destructive Rollback Action">
            <p>
              Rolling back this batch will permanently delete all{' '}
              <strong className="num">{batchToDelete.valid_rows} trades</strong> it created, with their notes and tags.
            </p>
          </Notice>

          <dl className="mt-4 divide-y divide-rule text-sm">
            {[
              ['File', batchToDelete.filename],
              ['Batch', batchToDelete.id],
              ['Imported', formatDateTime(batchToDelete.committed_at || batchToDelete.created_at)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-6 py-2">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="num min-w-0 truncate font-medium text-ink" title={value}>{value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-3 text-sm text-muted">
            This action cannot be undone through the UI. You can import the original file again later.
          </p>

          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setBatchToDelete(null)} disabled={rollbackMutation.isPending}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmRollback} isLoading={rollbackMutation.isPending}>
              Confirm Rollback
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
};
