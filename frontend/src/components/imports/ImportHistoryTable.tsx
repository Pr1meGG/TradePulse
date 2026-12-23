import React from 'react';
import type { ImportBatch } from '../../types/import';
import { Badge } from '../ui/Badge';
import { Card, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { formatDateTime } from '../../utils/formatters';
import { Undo2 } from 'lucide-react';

interface ImportHistoryTableProps {
  batches: ImportBatch[];
  isLoading?: boolean;
  onRetry?: () => void;
  isError?: boolean;
  onDeleteBatch?: (batch: ImportBatch) => void;
  deletingBatchId?: string | null;
}

export const ImportHistoryTable: React.FC<ImportHistoryTableProps> = ({
  batches,
  isLoading = false,
  isError = false,
  onRetry,
  onDeleteBatch,
  deletingBatchId,
}) => {
  return (
    <Card className="panel panel-hug">
      <CardHeader
        title="Import history"
        subtitle="Undo an import to remove every trade it added"
      />

      {isLoading ? (
        <div className="py-8 text-sm text-muted">Loading imports...</div>
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 py-4 text-sm text-muted">
          Your imports could not be loaded.
          <Button size="sm" onClick={onRetry}>Try again</Button>
        </div>
      ) : batches.length === 0 ? (
        <div className="py-4 text-sm text-muted">
          No files imported into this book yet.
        </div>
      ) : (
        <div className="panel-body overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr className="border-b border-rule text-xs text-muted">
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0">Filename</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0">Parser</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0 text-right">Total</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0 text-right">Valid</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0 text-right">Duplicates</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0 text-right">Invalid</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0">Status</th>
                <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0">Date</th>
                {onDeleteBatch && <th scope="col" className="whitespace-nowrap py-2 px-3 font-medium first:pl-0 last:pr-0 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule num">
              {batches.map((batch) => {
                const isCommitted = batch.status === 'COMMITTED';
                const isFailed = batch.status === 'FAILED';
                const isCurrentDeleting = deletingBatchId === batch.id;

                return (
                  <tr key={batch.id} className="hover:bg-hover text-ink-2">
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 font-medium text-ink">
                      <span className="block max-w-xs truncate" title={batch.filename}>{batch.filename}</span>
                    </td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-muted num text-xs">
                      {batch.parser_type}
                      {batch.file_hash && (
                        <span
                          className="block text-xs text-muted num"
                          title={`File hash ${batch.file_hash}`}
                        >
                          #{batch.file_hash.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-right text-ink">{batch.total_rows}</td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-right font-semibold text-ink">
                      {batch.valid_rows}
                    </td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-right">
                      {batch.duplicate_rows}
                    </td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-right">
                      {batch.invalid_rows}
                    </td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0">
                      <Badge variant={isCommitted ? 'neutral' : isFailed ? 'loss' : 'warn'}>
                        {isCommitted ? 'Imported' : isFailed ? 'Failed' : 'Not confirmed'}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-muted text-xs whitespace-nowrap">
                      {isCommitted ? (
                        <span title={`Committed ${formatDateTime(batch.committed_at!)}`}>
                          {formatDateTime(batch.committed_at!)}
                        </span>
                      ) : (
                        <span title={`Previewed ${formatDateTime(batch.created_at)}, not imported yet`}>
                          {formatDateTime(batch.created_at)}
                        </span>
                      )}
                    </td>
                    {onDeleteBatch && (
                      <td className="py-2.5 px-3 first:pl-0 last:pr-0 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDeleteBatch(batch)}
                          disabled={isCurrentDeleting}
                          isLoading={isCurrentDeleting}
                          aria-label={`Undo import ${batch.filename}`}
                          leftIcon={<Undo2 className="size-4" aria-hidden="true" />}
                        >
                          Undo Import
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
