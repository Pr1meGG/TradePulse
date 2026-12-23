import { formatPercent } from '../../utils/formatters';

const RADIUS = 42;
const LENGTH = 2 * Math.PI * RADIUS;

/** The win rate at which these average wins and losses cancel out, in percent. */
export function breakEvenRate(avgWin: number, avgLoss: number): number | null {
  const loss = Math.abs(avgLoss);
  return avgWin > 0 && loss > 0 ? (loss / (avgWin + loss)) * 100 : null;
}

interface WinRingProps {
  winRate: number;
  /** Drawn as a notch on the ring. */
  breakEven: number | null;
  className?: string;
}

/** Win rate as a ring, green for won and red for the rest. */
export function WinRing({ winRate, breakEven, className = 'size-36' }: WinRingProps) {
  const won = Math.min(Math.max(winRate, 0), 100);
  return (
    <div className={`relative shrink-0 ${className}`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--loss)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke="var(--gain)"
          strokeWidth="9"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - won / 100)}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
        {breakEven !== null && (
          <g transform={`rotate(${breakEven * 3.6} 50 50)`} className="transition-transform duration-500">
            <line x1="84" x2="100" y1="50" y2="50" stroke="var(--surface)" strokeWidth="6" />
            <line x1="84.5" x2="99.5" y1="50" y2="50" stroke="var(--mark)" strokeWidth="2.75" />
          </g>
        )}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num text-2xl font-semibold leading-none tracking-tight text-ink">
          {formatPercent(winRate, 1)}
        </span>
        <span className="mt-1 text-xs text-muted">win rate</span>
      </p>
    </div>
  );
}

/** Says what the notch means. */
export function BreakEvenNote({ winRate, breakEven }: Pick<WinRingProps, 'winRate' | 'breakEven'>) {
  if (breakEven === null) return null;
  // From the rounded figures, so the sum on screen adds up.
  const gap = Number(winRate.toFixed(1)) - Number(breakEven.toFixed(1));
  return (
    <p className="num text-sm text-ink-2">
      <span className="mr-1.5 inline-block h-3 w-1 rounded-full bg-mark align-[-1px]" aria-hidden="true" />
      Breaks even at {formatPercent(breakEven, 1)}. You are{' '}
      <strong className={`font-semibold ${gap < 0 ? 'text-loss' : 'text-gain'}`}>
        {Math.abs(gap).toFixed(1)} points {gap < 0 ? 'below' : 'above'}
      </strong>
      .
    </p>
  );
}

/** Money won against money lost, on one scale. */
export function WonLostBars({ won, lost, format }: { won: number; lost: number; format: (value: number) => string }) {
  const max = Math.max(won, lost, 1);
  return (
    <dl className="space-y-3">
      {(
        [
          ['Won', won, 'bar-right', 'text-gain'],
          ['Lost', lost, 'bar-left', 'text-loss'],
        ] as const
      ).map(([label, value, bar, tone]) => (
        <div key={label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className={`num font-semibold ${tone}`}>{format(value)}</dd>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
            <div
              className={`${bar} h-full rounded-full transition-[width] duration-500 ease-out`}
              style={{ width: `${(value / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </dl>
  );
}
