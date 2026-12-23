import { flipSign } from './manualTradeHelpers';

interface LossToggleProps {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** Sits inside an amount field, because phone number pads have no minus key. */
export function LossToggle({ value, disabled, onChange }: LossToggleProps) {
  const isLoss = value.trim().startsWith('-');
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label="Mark as a loss"
      aria-pressed={isLoss}
      onClick={() => onChange(flipSign(value))}
      className={`absolute inset-y-1 right-1 rounded-lg px-3 text-sm font-medium transition-colors ${
        isLoss ? 'bg-loss-soft text-loss' : 'bg-fill text-ink-2 hover:bg-fill-hover'
      }`}
    >
      Loss
    </button>
  );
}
