import React from 'react';
import type { ImportBatch } from '../../types/import';
import { Badge } from '../ui/Badge';
import { Card, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { formatDateTime } from '../../utils/formatters';
import { History, FileSpreadsheet, CheckCircle2, XCircle, Clock, Trash2 } from 'lucide-react';

interface ImportHistoryTableProps {
  batches: ImportBatch[];
  isLoading?: boolean;
  onDeleteBatch?: (batch: ImportBatch) => void;
  deletingBatchId?: string | null;
}

export const ImportHistoryTable: React.FC<ImportHistoryTableProps> = ({
  batches,
  isLoading = false,
  onDeleteBatch,
  deletingBatchId,
}) => {
  return (
    <Card>
      <CardHeader
        title="Import History & Audit Log"
        subtitle="Chronological audit trail of all ingestion batches"
        icon={<History className="w-4 h-4" />}
      />

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading import batches...</div>
      ) : batches.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No import batches recorded yet for this account.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#1E2638] text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3">Filename</th>
                <th className="py-2.5 px-3">Parser</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Valid</th>
                <th className="py-2.5 px-3 text-right">Duplicates</th>
                <th className="py-2.5 px-3 text-right">Invalid</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Date</th>
                {onDeleteBatch && <th className="py-2.5 px-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2638]/50 font-mono">
              {batches.map((batch) => {
                const isCommitted = batch.status === 'COMMITTED';
                const isFailed = batch.status === 'FAILED';
                const isCurrentDeleting = deletingBatchId === batch.id;

                return (
                  <tr key={batch.id} className="hover:bg-[#161D2E]/60 text-slate-300">
                    <td className="py-2.5 px-3 font-sans font-medium text-slate-200 flex items-center gap-2">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400" />
                      <span className="truncate max-w-xs">{batch.filename}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                      {batch.parser_type}
                      {batch.file_hash && (
                        <span
                          className="block text-[10px] text-slate-500 font-mono"
                          title={`File hash ${batch.file_hash}`}
                        >
                          #{batch.file_hash.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-200">{batch.total_rows}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-400 font-semibold">
                      {batch.valid_rows}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-400">
                      {batch.duplicate_rows}
                    </td>
                    <td className="py-2.5 px-3 text-right text-rose-400">
                      {batch.invalid_rows}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <Badge
                        variant={isCommitted ? 'green' : isFailed ? 'red' : 'yellow'}
                        size="sm"
                      >
                        {isCommitted ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : isFailed ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>{batch.status}</span>
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 text-[11px] font-sans whitespace-nowrap">
                      {isCommitted ? (
                        <span title={`Committed ${formatDateTime(batch.committed_at!)}`}>
                          {formatDateTime(batch.committed_at!)}
                        </span>
                      ) : (
                        <span title={`Previewed ${formatDateTime(batch.created_at)} — not yet committed`}>
                          {formatDateTime(batch.created_at)}
                        </span>
                      )}
                    </td>
                    {onDeleteBatch && (
                      <td className="py-2.5 px-3 text-right font-sans">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => onDeleteBatch(batch)}
                          disabled={isCurrentDeleting}
                          isLoading={isCurrentDeleting}
                          aria-label={`Undo import ${batch.filename}`}
                          leftIcon={<Trash2 className="w-3 h-3" />}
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
