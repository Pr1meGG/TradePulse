import React, { useEffect, useRef } from 'react';
import type { ImportCommitResponse, ImportPreviewResponse } from '../../types/import';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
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
            <Button variant="primary" className="min-h-10" onClick={onClose}>Upload another file</Button>
          ) : (
            <>
              <Button variant="outline" className="min-h-10" onClick={onClose} disabled={isCommitting}>
                Cancel
              </Button>
              <Button
                variant="primary"
                className="min-h-10"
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
      <div className="space-y-4 text-sm text-slate-300">
        <ol aria-label="Import steps" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
          {['Upload', 'Review', 'Confirm'].map((step, index) => (
            <li
              key={step}
              aria-current={step === currentStep ? 'step' : undefined}
              className={step === currentStep ? 'font-semibold text-blue-300' : undefined}
            >
              {index + 1}. {step}
            </li>
          ))}
        </ol>

        <dl className="grid gap-1 text-xs sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-slate-400">Target account</dt>
            <dd className="break-words font-semibold text-slate-100">{accountName || 'Selected account'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-slate-400">Broker source timezone</dt>
            <dd className="break-words font-semibold text-slate-100">{sourceTimezone || 'Unavailable'}</dd>
          </div>
        </dl>

        {result ? (
          <section className="space-y-3">
            <h3 ref={resultHeadingRef} tabIndex={-1} className="font-semibold text-slate-100 focus:outline-none">
              {result.status === 'COMMITTED' ? 'Import complete' : 'Import failed'}
            </h3>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                <dt className="text-xs text-emerald-300">Imported</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-emerald-200">{result.imported_count}</dd>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <dt className="text-xs text-amber-300">Duplicates skipped</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-amber-200">{result.skipped_duplicate_count}</dd>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
                <dt className="text-xs text-rose-300">Failed rows</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-rose-200">{result.failed_count}</dd>
              </div>
            </dl>
          </section>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                <dt className="text-xs font-semibold text-emerald-300">Valid trades</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-emerald-200">{preview.valid_rows}</dd>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <dt className="text-xs text-amber-300">Duplicate rows</dt>
                <dd className="mt-2 text-xl font-semibold tabular-nums text-amber-200">{preview.duplicate_rows}</dd>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
                <dt className="text-xs text-rose-300">Invalid rows</dt>
                <dd className="mt-2 text-xl font-semibold tabular-nums text-rose-200">{preview.invalid_rows}</dd>
              </div>
              <div className="rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3">
                <dt className="text-xs text-slate-400">Total rows</dt>
                <dd className="mt-2 text-xl font-semibold tabular-nums text-slate-100">{preview.total_rows}</dd>
              </div>
            </dl>

            {isAllDuplicates ? (
              <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <h3 className="font-semibold">All trades already imported</h3>
                <p>All {preview.total_rows} trade tickets in this file are already saved in this account.</p>
              </div>
            ) : !hasNewValidTrades && (
              <p className="rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3 text-xs text-slate-200">
                {preview.total_rows === 0 ? 'This file contains no trade rows.' : 'This file contains no new valid trades.'}
              </p>
            )}

            <p className="text-xs leading-relaxed text-slate-400">
              Duplicate tickets already exist in this account. Invalid rows failed validation.
              The importer skips duplicate and invalid rows.
            </p>

            {preview.warnings.length > 0 && (
              <section className="space-y-1 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-slate-300">
                <h3 className="font-semibold text-blue-200">Parser notices</h3>
                <ul className="list-disc space-y-1 break-words pl-4">
                  {preview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
                </ul>
              </section>
            )}

            {preview.sample_errors.length > 0 && (
              <section className="space-y-1 rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3 text-xs">
                <h3 className="font-semibold text-slate-100">Sample row issues</h3>
                <p className="text-slate-400">Examples of issues reported during preview, including duplicate tickets and validation errors.</p>
                <ul className="list-disc space-y-1 break-words pl-4">
                  {preview.sample_errors.map((issue, index) => (
                    <li key={index}><span className="font-semibold">Row {issue.row}</span> · {issue.error}</li>
                  ))}
                </ul>
              </section>
            )}

            {sampleTrades.length > 0 && (
              <section className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
                  <h3 className="font-semibold text-slate-100">Sample valid trades ({sampleTrades.length} shown)</h3>
                  <span className="break-words text-slate-400">{preview.parser_type}</span>
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Sample valid trades"
                  className="max-h-56 overflow-auto rounded-lg border border-[#1E2638] bg-[#0A0E17] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-400"
                >
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-[#161D2E] text-slate-300">
                      <tr>
                        <th scope="col" className="px-3 py-2">Ticket</th>
                        <th scope="col" className="px-3 py-2">Symbol</th>
                        <th scope="col" className="px-3 py-2">Type</th>
                        <th scope="col" className="px-3 py-2 text-right">Lots</th>
                        <th scope="col" className="px-3 py-2 whitespace-nowrap">Close time</th>
                        <th scope="col" className="px-3 py-2 text-right whitespace-nowrap">Net P&amp;L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2638] tabular-nums">
                      {sampleTrades.map((trade) => (
                        <tr key={trade.row_number}>
                          <td className="px-3 py-2">{trade.ticket}</td>
                          <td className="px-3 py-2 font-semibold text-slate-100">{trade.symbol}</td>
                          <td className="px-3 py-2">{trade.trade_type}</td>
                          <td className="px-3 py-2 text-right">{trade.quantity}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(trade.close_time)}</td>
                          <td className={`px-3 py-2 text-right font-semibold ${trade.net_pnl > 0 ? 'text-emerald-300' : trade.net_pnl < 0 ? 'text-rose-300' : 'text-slate-300'}`}>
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
              <p className="break-words text-xs text-slate-400">
                Confirm to import the valid trades into <strong className="text-slate-200">{accountName || 'the selected account'}</strong>.
              </p>
            )}
            {isCommitting && <p role="status" className="sr-only">Importing trades into {accountName || 'the selected account'}.</p>}
          </>
        )}
      </div>
    </Modal>
  );
};
