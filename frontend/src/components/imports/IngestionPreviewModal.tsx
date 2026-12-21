import React from 'react';
import type { ImportPreviewResponse } from '../../types/import';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  ArrowUpRight,
  ArrowDownRight,
  Database,
} from 'lucide-react';

interface IngestionPreviewModalProps {
  preview: ImportPreviewResponse | null;
  isOpen: boolean;
  isCommitting: boolean;
  currency?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const IngestionPreviewModal: React.FC<IngestionPreviewModalProps> = ({
  preview,
  isOpen,
  isCommitting,
  currency = 'USD',
  onConfirm,
  onClose,
}) => {
  if (!preview) return null;

  const hasNewValidTrades = preview.valid_rows > 0;
  const isAllDuplicates = preview.duplicate_rows === preview.total_rows && preview.total_rows > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Ingestion Preview: ${preview.filename}`}
      size="xl"
    >
      <div className="space-y-5 text-xs">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-3 bg-[#0A0E17] border border-[#1E2638] rounded-xl text-center">
            <span className="text-[10px] uppercase font-semibold text-slate-400 block">
              Total Rows
            </span>
            <span className="text-xl font-bold font-mono text-slate-100 mt-1 block">
              {preview.total_rows}
            </span>
          </div>
          <div className="p-3 bg-[#0A0E17] border border-emerald-500/30 rounded-xl text-center">
            <span className="text-[10px] uppercase font-semibold text-emerald-400 block">
              New Valid
            </span>
            <span className="text-xl font-bold font-mono text-emerald-400 mt-1 block">
              {preview.valid_rows}
            </span>
          </div>
          <div className="p-3 bg-[#0A0E17] border border-amber-500/30 rounded-xl text-center">
            <span className="text-[10px] uppercase font-semibold text-amber-400 block">
              Duplicates
            </span>
            <span className="text-xl font-bold font-mono text-amber-400 mt-1 block">
              {preview.duplicate_rows}
            </span>
          </div>
          <div className="p-3 bg-[#0A0E17] border border-rose-500/30 rounded-xl text-center">
            <span className="text-[10px] uppercase font-semibold text-rose-400 block">
              Invalid
            </span>
            <span className="text-xl font-bold font-mono text-rose-400 mt-1 block">
              {preview.invalid_rows}
            </span>
          </div>
        </div>

        {/* Warnings or Duplicate alerts */}
        {isAllDuplicates && (
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-2 text-amber-400">
            <Copy className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold block">All trades already imported</strong>
              All {preview.total_rows} trade tickets in this file are already saved in this account. No new trades will be written.
            </div>
          </div>
        )}

        {preview.warnings && preview.warnings.length > 0 && (
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg space-y-1 text-blue-300">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Parser Notices</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-300">
              {preview.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {preview.sample_errors && preview.sample_errors.length > 0 && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg space-y-1 text-rose-400">
            <div className="font-semibold flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5" />
              <span>Row Validation Errors</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-300">
              {preview.sample_errors.map((err, i) => (
                <li key={i}>
                  Row #{err.row}: {err.error}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Sample Parsed Trades Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="font-semibold uppercase tracking-wider text-[11px]">
              Sample Parsed Trades ({preview.preview_trades.length} previewed)
            </span>
            <span className="font-mono text-[10px]">Parser: {preview.parser_type}</span>
          </div>

          <div className="max-h-60 overflow-y-auto border border-[#1E2638] rounded-lg bg-[#0A0E17]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2638] text-[10px] font-semibold text-slate-400 uppercase bg-[#161D2E]/50 sticky top-0">
                  <th className="py-2 px-3">Ticket</th>
                  <th className="py-2 px-3">Symbol</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3 text-right">Lots</th>
                  <th className="py-2 px-3">Close Time</th>
                  <th className="py-2 px-3 text-right">Net P&L</th>
                  <th className="py-2 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638]/40 font-mono text-[11px]">
                {preview.preview_trades.map((t, idx) => (
                  <tr key={idx} className="hover:bg-[#161D2E]/40 text-slate-300">
                    <td className="py-2 px-3 text-slate-400">{t.ticket}</td>
                    <td className="py-2 px-3 font-semibold text-slate-100 font-sans">
                      {t.symbol}
                    </td>
                    <td className="py-2 px-3 font-sans">
                      <Badge variant={t.trade_type === 'BUY' ? 'blue' : 'purple'} size="sm">
                        {t.trade_type === 'BUY' ? (
                          <ArrowUpRight className="w-3 h-3" />
                        ) : (
                          <ArrowDownRight className="w-3 h-3" />
                        )}
                        <span>{t.trade_type}</span>
                      </Badge>
                    </td>
                    <td className="py-2 px-3 text-right">{t.quantity}</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">
                      {formatDateTime(t.close_time)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-bold ${
                        t.net_pnl > 0
                          ? 'text-emerald-400'
                          : t.net_pnl < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatCurrency(t.net_pnl, currency, true)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      {t.is_valid ? (
                        <span className="inline-flex items-center text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-rose-400" title={t.validation_errors?.join(', ')}>
                          <XCircle className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1E2638]">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isCommitting}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={onConfirm}
            disabled={isCommitting || (!hasNewValidTrades && preview.total_rows > 0)}
          >
            <Database className="w-3.5 h-3.5 mr-1.5" />
            <span>
              {isCommitting
                ? 'Persisting Trades...'
                : hasNewValidTrades
                ? `Confirm & Ingest ${preview.valid_rows} Trades`
                : 'Commit Import'}
            </span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
