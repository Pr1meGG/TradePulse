import React from 'react';
import { AlertTriangle, BookOpenCheck, Clock, FileSpreadsheet } from 'lucide-react';
import { Card, CardHeader } from '../ui/Card';
import { Badge } from '../ui/Badge';

const COMING_LATER_PLATFORMS = [
  'Zerodha',
  'Groww',
  'Upstox',
  'Dhan',
  'Binance',
  'Bybit',
  'TradingView HTML',
];

export const PlatformImportGuide: React.FC = () => {
  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <CardHeader
        title="Manual-First & Platform Import Guide"
        subtitle="Honest guide to what works today versus broker connectors planned for a later phase"
        icon={<BookOpenCheck className="w-4 h-4 text-blue-400" />}
        className="mb-1"
      />

      <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-xs text-indigo-100 leading-relaxed">
        <strong className="text-white">Manual-first workflow:</strong> Logging trades with{' '}
        <span className="font-semibold">+ Trade</span> is the primary workflow today. Automated
        broker sync and additional statement parsers are planned for a later phase. All monetary
        values are displayed in <strong className="text-white">INR (₹)</strong> with Indian number
        grouping without mutating or converting historical figures.
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* MT4 / MT5 */}
        <div className="min-w-0 rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-100 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              MetaTrader 4 / MetaTrader 5
            </span>
            <Badge variant="emerald" size="sm">.xlsx / .csv</Badge>
          </div>
          <ul className="list-disc pl-4 space-y-1 text-slate-300 leading-relaxed">
            <li>
              <strong>MT5:</strong> Open <em>Toolbox → History</em>, right-click →{' '}
              <em>Report → Open XML (Excel)</em> to export <code>.xlsx</code> (or save as{' '}
              <code>.csv</code>).
            </li>
            <li>
              <strong>MT4:</strong> Open <em>Terminal → Account History</em>, right-click →{' '}
              <em>Save as Report</em>. MT4 writes HTML by default, so open it in Excel / Sheets and
              re-save as <code>.xlsx</code> or <code>.csv</code>.
            </li>
            <li className="text-slate-400">
              Expected headers: Ticket/Order/Position/Deal, Open Time, Type, Volume/Lots, Symbol/Item,
              Open/Close Price, S/L, T/P, Close Time, Commission, Taxes, Swap, Profit/P/L, Comment.
            </li>
          </ul>
        </div>

        {/* Custom Journal */}
        <div className="min-w-0 rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-100 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              Custom Journal Spreadsheet
            </span>
            <Badge variant="blue" size="sm">.xlsx / .csv</Badge>
          </div>
          <p className="text-slate-300 leading-relaxed">
            Sheet header row must include both <code>DATE</code> and <code>P/L</code> columns
            (expense sheets with <code>DAILY EXPENSES</code> or <code>PARTICULARS</code> are
            skipped):
          </p>
          <ol className="list-decimal pl-4 space-y-0.5 text-slate-300 leading-relaxed">
            <li>
              <code>Col A (DATE)</code>: trade date (or day number under a month heading row).
            </li>
            <li>
              <code>Col B (DAY)</code>: optional weekday label.
            </li>
            <li>
              <code>Col C</code>: optional direction (<code>buy</code>/<code>long</code> or{' '}
              <code>sell</code>/<code>short</code>).
            </li>
            <li>
              <code>Col D (RESULT)</code>: result note (or notes in CSV).
            </li>
            <li>
              <code>Col E (P/L)</code>: signed numeric Net P&amp;L (₹).
            </li>
            <li>
              <code>Col F</code>: optional notes / <code>P/L IN ₹</code> column (Excel).
            </li>
          </ol>
        </div>
      </div>

      {/* Binary .xls warning */}
      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
        <span>
          <strong>Binary <code>.xls</code> is not supported:</strong> The Excel reader (
          <code>openpyxl</code>) only supports modern OOXML <code>.xlsx</code> workbooks and{' '}
          <code>.csv</code> files. Please re-save legacy <code>.xls</code> statements as{' '}
          <code>.xlsx</code> or <code>.csv</code> before uploading.
        </span>
      </div>

      {/* Coming Later */}
      <div className="rounded-lg border border-[#1E2638] bg-[#0A0E17] p-3.5 space-y-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span>Coming Later (not yet supported)</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {COMING_LATER_PLATFORMS.map((platform) => (
            <Badge key={platform} variant="neutral" size="sm">
              {platform}
            </Badge>
          ))}
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Direct connectors and HTML statement parsers for these platforms are planned for a later
          phase. Until then, record those executions manually with <strong>+ Trade</strong> or
          format them into the custom journal <code>.xlsx</code> / <code>.csv</code> columns above.
        </p>
      </div>
    </Card>
  );
};
