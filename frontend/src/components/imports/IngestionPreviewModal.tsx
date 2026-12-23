import React, { useEffect, useRef } from 'react';
import type { ImportCommitResponse, ImportPreviewResponse } from '../../types/import';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { pnlTone } from '../ui/Pnl';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

interface IngestionPreviewModalProps {
  preview: ImportPreviewResponse | null;
  result?: ImportCommitResponse | null;
  isOpen: boolean;
  isCommitting: boolean;
  currency?: string;
  accountName?: string;
  sourceTimezone?: string;
  onConfirm: () => void;
  onClose: () => void;
}

const Count: React.FC<{ label: string; value: number; strong?: boolean }> = ({ label, value, strong }) => (
  <div>
    <dt className="text-sm text-muted">{label}</dt>
    <dd className={`num text-3xl leading-tight text-ink ${strong ? 'font-bold' : 'font-medium'}`}>{value}</dd>
  </div>
);

export const IngestionPreviewModal: React.FC<IngestionPreviewModalProps> = ({
  preview,
  result,
  isOpen,
  isCommitting,
  currency = 'INR',
  accountName,
  sourceTimezone,
  onConfirm,
  onClose,
}) => {
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isOpen && result) resultHeadingRef.current?.focus();
  }, [isOpen, result]);

  if (!preview) return null;

  const hasNewValidTrades = preview.valid_rows > 0;
  const isAllDuplicates = preview.total_rows > 0 && preview.duplicate_rows === preview.total_rows;
  const sampleTrades = preview.preview_trades.filter((trade) => trade.is_valid);
  const currentStep = isCommitting || result ? 'Confirm' : 'Review';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      dismissDisabled={isCommitting}
      manageFocus
      title={result ? `Import result: ${preview.filename}` : `Ingestion Preview: ${preview.filename}`}
      size="2xl"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {result ? (
            <Button variant="primary" onClick={onClose}>Upload another file</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose} disabled={isCommitting}>
                Cancel
              </Button>
              <Button
                variant="primary"
               
                onClick={onConfirm}
                disabled={!hasNewValidTrades}
                isLoading={isCommitting}
              >
                {isCommitting
                  ? 'Importing trades…'
                  : hasNewValidTrades
                    ? `Confirm & Ingest ${preview.valid_rows} ${preview.valid_rows === 1 ? 'Trade' : 'Trades'}`
                    : 'Commit Import'}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-4 text-sm text-ink-2">
        <ol aria-label="Import steps" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {['Upload', 'Review', 'Confirm'].map((step, index) => (
            <li
              key={step}
              aria-current={step === currentStep ? 'step' : undefined}
              className={step === currentStep ? 'font-semibold text-link' : undefined}
            >
              {index + 1}. {step}
            </li>
          ))}
        </ol>

        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-muted">Saving to</dt>
            <dd className="break-words font-semibold text-ink">{accountName || 'Selected account'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted">File timezone</dt>
            <dd className="break-words font-semibold text-ink">{sourceTimezone || 'Unavailable'}</dd>
          </div>
        </dl>

        {result ? (
          <section className="space-y-3">
            <h3 ref={resultHeadingRef} tabIndex={-1} className="font-semibold text-ink">
              {result.status === 'COMMITTED' ? 'Import complete' : 'Import failed'}
            </h3>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-rule py-4 sm:grid-cols-3">
              <Count label="Imported" value={result.imported_count} strong />
              <Count label="Duplicates skipped" value={result.skipped_duplicate_count} />
              <Count label="Failed rows" value={result.failed_count} />
            </dl>
          </section>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-rule py-4 sm:grid-cols-4">
              <Count label="Valid trades" value={preview.valid_rows} strong />
              <Count label="Duplicate rows" value={preview.duplicate_rows} />
              <Count label="Invalid rows" value={preview.invalid_rows} />
              <Count label="Total rows" value={preview.total_rows} />
            </dl>

            {isAllDuplicates ? (
              <Notice tone="warn" title="All trades already imported">
                <p>All {preview.total_rows} trade tickets in this file are already saved in this account.</p>
              </Notice>
            ) : !hasNewValidTrades && (
              <p className="text-sm text-ink">
                {preview.total_rows === 0 ? 'This file contains no trade rows.' : 'This file contains no new valid trades.'}
              </p>
            )}

            <p className="text-sm text-muted">
              Duplicate and invalid rows are skipped. Only the valid trades are saved.
            </p>

            {preview.warnings.length > 0 && (
              <Notice tone="info" title="Notes about this file">
                <ul className="list-disc space-y-1 break-words pl-4">
                  {preview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
                </ul>
              </Notice>
            )}

            {preview.sample_errors.length > 0 && (
              <section className="space-y-1 text-sm">
                <h3 className="font-semibold text-ink">Rows with problems</h3>
                <p className="text-muted">A sample of the duplicate and invalid rows.</p>
                <ul className="list-disc space-y-1 break-words pl-4">
                  {preview.sample_errors.map((issue, index) => (
                    <li key={index}><span className="font-semibold">Row {issue.row}</span>: {issue.error}</li>
                  ))}
                </ul>
              </section>
            )}

            {sampleTrades.length > 0 && (
              <section className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                  <h3 className="font-semibold text-ink">Sample valid trades ({sampleTrades.length} shown)</h3>
                  <span className="break-words text-muted">{preview.parser_type}</span>
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Sample valid trades"
                  className="max-h-56 overflow-auto rounded-lg border border-rule"
                >
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="sticky top-0 bg-hover text-xs text-ink-2">
                      <tr>
                        <th scope="col" className="px-3 py-2">Ticket</th>
                        <th scope="col" className="px-3 py-2">Symbol</th>
                        <th scope="col" className="px-3 py-2">Type</th>
                        <th scope="col" className="px-3 py-2 text-right">Lots</th>
                        <th scope="col" className="px-3 py-2 whitespace-nowrap">Close time</th>
                        <th scope="col" className="px-3 py-2 text-right whitespace-nowrap">Net P&amp;L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule num">
                      {sampleTrades.map((trade) => (
                        <tr key={trade.row_number}>
                          <td className="px-3 py-2">{trade.ticket}</td>
                          <td className="px-3 py-2 font-semibold text-ink">{trade.symbol}</td>
                          <td className="px-3 py-2">{trade.trade_type}</td>
                          <td className="px-3 py-2 text-right">{trade.quantity}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(trade.close_time)}</td>
                          <td className={`px-3 py-2 text-right font-semibold ${pnlTone(trade.net_pnl)}`}>
                            {formatCurrency(trade.net_pnl, currency, true)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {hasNewValidTrades && (
              <p className="break-words text-sm text-muted">
                Confirm to import the valid trades into <strong className="text-ink">{accountName || 'the selected account'}</strong>.
              </p>
            )}
            {isCommitting && <p role="status" className="sr-only">Importing trades into {accountName || 'the selected account'}.</p>}
          </>
        )}
      </div>
    </Modal>
  );
};
