import React, { useId } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { LossToggle } from './LossToggle';
import {
  choiceClass,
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

  const isCustomStrategy = values.strategy === CUSTOM_STRATEGY_VALUE;

  return (
    <div className="space-y-4">
      {/* Row 1: Symbol & Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={symbolId} className="block mb-1.5 text-sm font-medium text-ink">
            Symbol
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
            placeholder="e.g. RELIANCE"
            disabled={disabled}
            required
            aria-invalid={Boolean(errors.symbol)}
            aria-describedby={errors.symbol ? `${symbolId}-err` : undefined}
            className="field uppercase placeholder:normal-case"
          />
          {errors.symbol && (
            <p id={`${symbolId}-err`} className="mt-1 text-xs text-loss">
              {errors.symbol}
            </p>
          )}
        </div>

        <div>
          <span id={sideLabelId} className="block mb-1.5 text-sm font-medium text-ink">
            Side
          </span>
          <div
            role="group"
            aria-labelledby={sideLabelId}
            className="grid grid-cols-2 gap-2"
          >
            {SIDE_OPTIONS.map((opt) => {
              const selected = values.tradeType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => onChange('tradeType', opt.value)}
                  className={choiceClass(selected)}
                >
                  {opt.value === 'BUY' ? (
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="size-4" aria-hidden="true" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {errors.tradeType && (
            <p className="mt-1 text-xs text-loss">{errors.tradeType}</p>
          )}
        </div>
      </div>

      {/* Row 2: Lots & Net P&L (₹) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={quantityId} className="block mb-1.5 text-sm font-medium text-ink">
            Lots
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
            className="field num"
          />
          {errors.quantity ? (
            <p id={`${quantityId}-err`} className="mt-1 text-xs text-loss">
              {errors.quantity}
            </p>
          ) : (
            <p id={`${quantityId}-hint`} className="mt-0.5 text-xs text-muted">
              Up to 4 decimals
            </p>
          )}
        </div>

        <div>
          <label htmlFor={pnlId} className="block mb-1.5 text-sm font-medium text-ink">
            Net P&amp;L (₹)
          </label>
          <div className="relative">
            <input
              id={pnlId}
              name="net_pnl"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={values.netPnl}
              onChange={(e) => onChange('netPnl', e.target.value)}
              placeholder="e.g. 1250.50"
              disabled={disabled}
              required
              aria-invalid={Boolean(errors.netPnl)}
              aria-describedby={errors.netPnl ? `${pnlId}-err` : `${pnlId}-hint`}
              className="field num pr-20"
            />
            <LossToggle
              value={values.netPnl}
              disabled={disabled}
              onChange={(value) => onChange('netPnl', value)}
            />
          </div>
          {errors.netPnl ? (
            <p id={`${pnlId}-err`} className="mt-1 text-xs text-loss">
              {errors.netPnl}
            </p>
          ) : (
            <p id={`${pnlId}-hint`} className="mt-0.5 text-xs text-muted">
              Tap Loss for a losing trade
            </p>
          )}
        </div>
      </div>

      {/* Row 3: Strategy */}
      <div>
        <label htmlFor={strategyId} className="block mb-1.5 text-sm font-medium text-ink">
          Strategy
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
          className="field"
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
              className="field"
            />
          </div>
        )}

        {errors.strategy && (
          <p id={`${strategyId}-err`} className="mt-1 text-xs text-loss">
            {errors.strategy}
          </p>
        )}
      </div>

      {/* Row 4: Result */}
      <div>
        <span id={resultLabelId} className="block mb-1.5 text-sm font-medium text-ink">
          Result
        </span>
        <div
          role="group"
          aria-labelledby={resultLabelId}
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {EXIT_RESULT_OPTIONS.map((opt) => {
            const selected = values.result === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => onChange('result', opt.value)}
                className={choiceClass(selected)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {errors.result && (
          <p className="mt-1 text-xs text-loss">{errors.result}</p>
        )}
      </div>
    </div>
  );
};
