import React, { useId } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import {
  CUSTOM_STRATEGY_VALUE,
  EXIT_RESULT_OPTIONS,
  SIDE_OPTIONS,
  type ManualTradeFieldErrors,
  type ManualTradeFormValues,
} from './manualTradeHelpers';

interface ManualTradeFieldsProps {
  values: ManualTradeFormValues;
  strategyOptions: string[];
  errors?: ManualTradeFieldErrors;
  disabled?: boolean;
  symbolInputRef?: React.RefObject<HTMLInputElement | null>;
  onChange: <K extends keyof ManualTradeFormValues>(
    field: K,
    value: ManualTradeFormValues[K]
  ) => void;
}

const inputBaseClass =
  'w-full bg-[#0D131F] border rounded-lg px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-1 disabled:opacity-60';

export const ManualTradeFields: React.FC<ManualTradeFieldsProps> = ({
  values,
  strategyOptions,
  errors = {},
  disabled = false,
  symbolInputRef,
  onChange,
}) => {
  const symbolId = useId();
  const sideLabelId = useId();
  const quantityId = useId();
  const pnlId = useId();
  const strategyId = useId();
  const customStrategyId = useId();
  const resultLabelId = useId();

  const fieldBorder = (hasError?: string) =>
    hasError
      ? 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500'
      : 'border-[#1E2638] focus:border-indigo-500 focus:ring-indigo-500';

  const isCustomStrategy = values.strategy === CUSTOM_STRATEGY_VALUE;

  return (
    <div className="space-y-3">
      {/* Row 1: Symbol & Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={symbolId} className="block text-xs font-medium text-slate-300 mb-1">
            Symbol <span className="text-rose-400">*</span>
          </label>
          <input
            ref={symbolInputRef}
            id={symbolId}
            name="symbol"
            type="text"
            autoComplete="off"
            maxLength={50}
            value={values.symbol}
            onChange={(e) => onChange('symbol', e.target.value)}
            placeholder="e.g. XAUUSD, BTCUSD"
            disabled={disabled}
            required
            aria-invalid={Boolean(errors.symbol)}
            aria-describedby={errors.symbol ? `${symbolId}-err` : undefined}
            className={`${inputBaseClass} ${fieldBorder(errors.symbol)} uppercase`}
          />
          {errors.symbol && (
            <p id={`${symbolId}-err`} className="mt-1 text-[11px] text-rose-400">
              {errors.symbol}
            </p>
          )}
        </div>

        <div>
          <span id={sideLabelId} className="block text-xs font-medium text-slate-300 mb-1">
            Side <span className="text-rose-400">*</span>
          </span>
          <div
            role="group"
            aria-labelledby={sideLabelId}
            className="grid grid-cols-2 gap-2"
          >
            {SIDE_OPTIONS.map((opt) => {
              const selected = values.tradeType === opt.value;
              const activeClass =
                opt.value === 'BUY'
                  ? 'bg-blue-500/20 border-blue-500/50 text-blue-300'
                  : 'bg-purple-500/20 border-purple-500/50 text-purple-300';
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => onChange('tradeType', opt.value)}
                  className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 ${
                    selected
                      ? activeClass
                      : 'bg-[#0D131F] border-[#1E2638] text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {opt.value === 'BUY' ? (
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {errors.tradeType && (
            <p className="mt-1 text-[11px] text-rose-400">{errors.tradeType}</p>
          )}
        </div>
      </div>

      {/* Row 2: Lots & Net P&L (₹) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={quantityId} className="block text-xs font-medium text-slate-300 mb-1">
            Lots <span className="text-rose-400">*</span>
          </label>
          <input
            id={quantityId}
            name="quantity"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={values.quantity}
            onChange={(e) => onChange('quantity', e.target.value)}
            placeholder="e.g. 0.0500"
            disabled={disabled}
            required
            aria-invalid={Boolean(errors.quantity)}
            aria-describedby={errors.quantity ? `${quantityId}-err` : `${quantityId}-hint`}
            className={`${inputBaseClass} ${fieldBorder(errors.quantity)} font-mono`}
          />
          {errors.quantity ? (
            <p id={`${quantityId}-err`} className="mt-1 text-[11px] text-rose-400">
              {errors.quantity}
            </p>
          ) : (
            <p id={`${quantityId}-hint`} className="mt-0.5 text-[10px] text-slate-500">
              Positive, up to 4 decimals
            </p>
          )}
        </div>

        <div>
          <label htmlFor={pnlId} className="block text-xs font-medium text-slate-300 mb-1">
            Net P&amp;L (₹) <span className="text-rose-400">*</span>
          </label>
          <input
            id={pnlId}
            name="net_pnl"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={values.netPnl}
            onChange={(e) => onChange('netPnl', e.target.value)}
            placeholder="e.g. 1250.50 or -450.00"
            disabled={disabled}
            required
            aria-invalid={Boolean(errors.netPnl)}
            aria-describedby={errors.netPnl ? `${pnlId}-err` : `${pnlId}-hint`}
            className={`${inputBaseClass} ${fieldBorder(errors.netPnl)} font-mono`}
          />
          {errors.netPnl ? (
            <p id={`${pnlId}-err`} className="mt-1 text-[11px] text-rose-400">
              {errors.netPnl}
            </p>
          ) : (
            <p id={`${pnlId}-hint`} className="mt-0.5 text-[10px] text-slate-500">
              Signed, up to 2 decimals. Sign is kept as entered.
            </p>
          )}
        </div>
      </div>

      {/* Row 3: Strategy */}
      <div>
        <label htmlFor={strategyId} className="block text-xs font-medium text-slate-300 mb-1">
          Strategy <span className="text-rose-400">*</span>
        </label>
        <select
          id={strategyId}
          name="strategy"
          value={values.strategy}
          onChange={(e) => onChange('strategy', e.target.value)}
          disabled={disabled}
          required
          aria-invalid={Boolean(errors.strategy && !isCustomStrategy)}
          aria-describedby={errors.strategy && !isCustomStrategy ? `${strategyId}-err` : undefined}
          className={`${inputBaseClass} ${fieldBorder(errors.strategy)}`}
        >
          {strategyOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value={CUSTOM_STRATEGY_VALUE}>Custom strategy...</option>
        </select>

        {isCustomStrategy && (
          <div className="mt-2">
            <label htmlFor={customStrategyId} className="sr-only">
              Custom strategy
            </label>
            <input
              id={customStrategyId}
              name="custom_strategy"
              type="text"
              autoComplete="off"
              maxLength={100}
              value={values.customStrategy}
              onChange={(e) => onChange('customStrategy', e.target.value)}
              placeholder="Enter custom strategy name"
              disabled={disabled}
              required
              aria-invalid={Boolean(errors.strategy)}
              aria-describedby={errors.strategy ? `${strategyId}-err` : undefined}
              className={`${inputBaseClass} ${fieldBorder(errors.strategy)}`}
            />
          </div>
        )}

        {errors.strategy && (
          <p id={`${strategyId}-err`} className="mt-1 text-[11px] text-rose-400">
            {errors.strategy}
          </p>
        )}
      </div>

      {/* Row 4: Result */}
      <div>
        <span id={resultLabelId} className="block text-xs font-medium text-slate-300 mb-1">
          Result <span className="text-rose-400">*</span>
        </span>
        <div
          role="group"
          aria-labelledby={resultLabelId}
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {EXIT_RESULT_OPTIONS.map((opt) => {
            const selected = values.result === opt.value;
            let activeStyle = 'bg-slate-700/40 border-slate-400 text-slate-100';
            if (opt.value === 'TP') {
              activeStyle = 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300';
            } else if (opt.value === 'SL') {
              activeStyle = 'bg-rose-500/20 border-rose-500/50 text-rose-300';
            } else if (opt.value === 'TRAILING_SL') {
              activeStyle = 'bg-amber-500/20 border-amber-500/50 text-amber-300';
            } else if (opt.value === 'MANUAL_CLOSE') {
              activeStyle = 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200';
            }
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => onChange('result', opt.value)}
                className={`px-2 py-1.5 rounded-lg border text-xs font-medium transition text-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 ${
                  selected
                    ? activeStyle
                    : 'bg-[#0D131F] border-[#1E2638] text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {errors.result && (
          <p className="mt-1 text-[11px] text-rose-400">{errors.result}</p>
        )}
      </div>
    </div>
  );
};
