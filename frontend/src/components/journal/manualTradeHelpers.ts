import type { ExitResult, ManualTradeCreate, Tag, Trade } from '../../types/trade';

export const GUARANTEED_STRATEGY = 'radar';
export const CUSTOM_STRATEGY_VALUE = '__CUSTOM_STRATEGY__';

export const SIDE_OPTIONS: ReadonlyArray<{ value: 'BUY' | 'SELL'; label: string }> = [
  { value: 'BUY', label: 'Buy' },
  { value: 'SELL', label: 'Sell' },
];

export const EXIT_RESULT_OPTIONS: ReadonlyArray<{ value: ExitResult; label: string }> = [
  { value: 'TP', label: 'TP' },
  { value: 'SL', label: 'SL' },
  { value: 'TRAILING_SL', label: 'Trailing SL' },
  { value: 'MANUAL_CLOSE', label: 'Manual close' },
];

const EXIT_RESULT_SET = new Set<string>(EXIT_RESULT_OPTIONS.map((opt) => opt.value));
const QUANTITY_PATTERN = /^(?:\d+(?:\.\d{1,4})?|\.\d{1,4})$/;
const PNL_PATTERN = /^[+-]?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;

export interface ManualTradeFormValues {
  symbol: string;
  tradeType: 'BUY' | 'SELL' | '';
  quantity: string;
  netPnl: string;
  strategy: string;
  customStrategy: string;
  result: ExitResult | '';
}

export type ManualTradeFieldKey =
  | 'symbol'
  | 'tradeType'
  | 'quantity'
  | 'netPnl'
  | 'strategy'
  | 'result';

export type ManualTradeFieldErrors = Partial<Record<ManualTradeFieldKey, string>>;

export const INITIAL_MANUAL_TRADE_VALUES: ManualTradeFormValues = {
  symbol: '',
  tradeType: '',
  quantity: '',
  netPnl: '',
  strategy: GUARANTEED_STRATEGY,
  customStrategy: '',
  result: '',
};

/** Turns a typed amount into a loss, or back into a profit. */
export function flipSign(value: string): string {
  const amount = value.trim();
  return amount.startsWith('-') ? amount.slice(1) : `-${amount.replace(/^\+/, '')}`;
}

export function isExitResult(value: string | null | undefined): value is ExitResult {
  return Boolean(value && EXIT_RESULT_SET.has(value));
}

export function isSixFieldManualTrade(trade: Trade): boolean {
  if (trade.is_progress_eligible) return true;
  return Boolean(
    trade.symbol &&
      trade.trade_type &&
      trade.quantity !== null &&
      trade.quantity !== undefined &&
      trade.strategy &&
      isExitResult(trade.result)
  );
}

export function buildStrategyOptions(
  accountTags: Tag[] = [],
  savedStrategies: string[] = [],
  currentStrategy?: string | null
): string[] {
  const seen = new Map<string, string>();
  const add = (raw: string | null | undefined) => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  };

  add(GUARANTEED_STRATEGY);
  for (const s of savedStrategies) add(s);
  for (const tag of accountTags) if (tag.kind !== 'HABIT') add(tag.name);
  add(currentStrategy);

  const rest = Array.from(seen.entries())
    .filter(([key]) => key !== GUARANTEED_STRATEGY)
    .map(([, val]) => val)
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

  return [GUARANTEED_STRATEGY, ...rest];
}

export function matchStrategyOption(
  value: string | null | undefined,
  options: string[]
): string {
  const trimmed = value?.trim();
  if (!trimmed) return GUARANTEED_STRATEGY;
  const match = options.find((opt) => opt.toLowerCase() === trimmed.toLowerCase());
  return match ?? trimmed;
}

export function resolveStrategy(strategy: string, customStrategy: string): string {
  if (strategy === CUSTOM_STRATEGY_VALUE) {
    return customStrategy.trim();
  }
  return strategy.trim();
}

export function validateQuantity(raw: string): { value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: 'Enter lots (positive number, up to 4 decimals).' };
  }
  if (!QUANTITY_PATTERN.test(trimmed)) {
    return { error: 'Lots must be a positive number with up to 4 decimal places.' };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) {
    return { error: 'Lots must be greater than 0.' };
  }
  if (num >= 1e8) {
    return { error: 'Lots value is too large.' };
  }
  return { value: num };
}

export function validateNetPnl(raw: string): { value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: 'Enter Net P&L (₹) with up to 2 decimal places.' };
  }
  if (!PNL_PATTERN.test(trimmed)) {
    return { error: 'Net P&L (₹) must be a valid signed number with up to 2 decimal places.' };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { error: 'Net P&L (₹) must be a valid number.' };
  }
  if (Math.abs(num) >= 1e13) {
    return { error: 'Net P&L (₹) value is too large.' };
  }
  return { value: Object.is(num, -0) ? 0 : num };
}

export function validateManualTradeForm(values: ManualTradeFormValues): {
  payload?: Omit<ManualTradeCreate, 'account_id'>;
  errors: ManualTradeFieldErrors;
  error?: string;
} {
  const errors: ManualTradeFieldErrors = {};

  const symbol = values.symbol.trim().toUpperCase();
  if (!symbol) {
    errors.symbol = 'Symbol is required.';
  } else if (symbol.length > 50) {
    errors.symbol = 'Symbol must be 50 characters or fewer.';
  }

  if (values.tradeType !== 'BUY' && values.tradeType !== 'SELL') {
    errors.tradeType = 'Select Buy or Sell.';
  }

  const quantityCheck = validateQuantity(values.quantity);
  if (quantityCheck.error) {
    errors.quantity = quantityCheck.error;
  }

  const pnlCheck = validateNetPnl(values.netPnl);
  if (pnlCheck.error) {
    errors.netPnl = pnlCheck.error;
  }

  const strategy = resolveStrategy(values.strategy, values.customStrategy);
  if (!strategy) {
    errors.strategy = 'Strategy is required.';
  } else if (strategy.length > 100) {
    errors.strategy = 'Strategy must be 100 characters or fewer.';
  }

  if (!isExitResult(values.result)) {
    errors.result = 'Select an exit result.';
  }

  const firstError = Object.values(errors)[0];
  if (firstError) {
    return { errors, error: firstError };
  }

  return {
    errors: {},
    payload: {
      symbol,
      trade_type: values.tradeType as 'BUY' | 'SELL',
      quantity: quantityCheck.value as number,
      net_pnl: pnlCheck.value as number,
      strategy,
      result: values.result as ExitResult,
    },
  };
}

export function toDateTimeLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object') {
    const record = err as {
      response?: {
        data?: {
          error?: { message?: unknown };
          detail?: unknown;
        };
      };
      message?: unknown;
    };
    const errorMessage = record.response?.data?.error?.message;
    if (typeof errorMessage === 'string' && errorMessage.trim()) return errorMessage;
    const detail = record.response?.data?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) =>
          item &&
          typeof item === 'object' &&
          typeof (item as { msg?: unknown }).msg === 'string'
            ? (item as { msg: string }).msg.trim()
            : ''
        )
        .filter(Boolean);
      if (messages.length > 0) return messages.join('; ');
    }
    if (typeof record.message === 'string' && record.message.trim()) return record.message;
  }
  return fallback;
}

/** Look of one option in a pick-one button group. */
export const choiceClass = (selected: boolean) =>
  `flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-sm font-semibold transition-[background-color,color,scale] duration-200 ease-spring active:scale-[0.97] disabled:opacity-60 ${
    selected
      ? 'bg-accent text-white shadow-(--button-shadow)'
      : 'ring-panel bg-fill text-ink hover:bg-fill-hover'
  }`;
