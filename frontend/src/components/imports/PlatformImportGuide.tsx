import React from 'react';
import { Card, CardHeader } from '../ui/Card';

const NOT_YET_SUPPORTED = ['Zerodha', 'Groww', 'Upstox', 'Dhan', 'Binance', 'Bybit', 'TradingView HTML'];

const JOURNAL_COLUMNS: Array<[string, string, string]> = [
  ['A', 'DATE', 'Date, or just the day number. Blank means the row above, or the next weekday named'],
  ['B', 'DAY', 'Weekday, optional'],
  ['C', 'Direction', 'buy, long, sell or short, optional. A note that starts with one also works'],
  ['D', 'RESULT', 'target or TP, SL, trailing SL. Other words are kept in the note'],
  ['E', 'P/L', 'Net P&L in rupees, with a minus sign for a loss'],
  ['F to I', 'Notes', 'Anything, optional, Excel only'],
];

export const PlatformImportGuide: React.FC = () => (
  <Card className="panel panel-hug">
    <CardHeader
      title="Manual-First & Platform Import Guide"
      subtitle="Logging trades with + Trade is the main way in. These files work too."
    />

    <div className="panel-body">
    <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
      <section className="min-w-0 text-sm text-ink-2">
        <h3 className="font-semibold text-ink">MetaTrader 4 and 5</h3>
        <dl className="mt-2 space-y-3">
          <div>
            <dt className="font-medium text-ink">MT5</dt>
            <dd>
              Open Toolbox, then History. Right-click, choose Report, then Open XML (Excel). Save as .xlsx or .csv.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">MT4</dt>
            <dd>
              Open Terminal, then Account History. Right-click and choose Save as Report. MT4 saves HTML, so open it in
              Excel or Sheets and save it again as .xlsx or .csv.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Columns it reads</dt>
            <dd className="text-muted">
              Ticket, order, position or deal; open and close time; type; volume or lots; symbol or item; open and close
              price; S/L; T/P; commission; taxes; swap; profit or P/L; comment.
            </dd>
          </div>
        </dl>
      </section>

      <section className="min-w-0 text-sm text-ink-2">
        <h3 className="font-semibold text-ink">Your own journal sheet</h3>
        <p className="mt-2">
          The header row needs both DATE and P/L. Sheets headed DAILY EXPENSES or PARTICULARS are skipped.
        </p>
        <table className="mt-3 w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-rule-strong text-xs text-muted">
              <th scope="col" className="py-1.5 pr-3 font-medium">Col</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">Header</th>
              <th scope="col" className="py-1.5 font-medium">What goes in it</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {JOURNAL_COLUMNS.map(([column, header, content]) => (
              <tr key={column} className="align-top">
                <td className="py-1.5 pr-3 text-muted">{column}</td>
                <td className="whitespace-nowrap py-1.5 pr-3 font-medium text-ink">{header}</td>
                <td className="py-1.5">{content}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>

    <p className="mt-6 border-t border-rule pt-4 text-sm text-muted">
      Old binary .xls files cannot be read, so save them as .xlsx or .csv first. There is no direct import yet for{' '}
      {NOT_YET_SUPPORTED.slice(0, -1).join(', ')} or {NOT_YET_SUPPORTED.at(-1)}. Log those trades by hand, or copy them
      into a journal sheet. Amounts are always shown in INR (₹) and never converted.
    </p>
    </div>
  </Card>
);
