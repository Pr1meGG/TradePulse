import type { ReactNode } from 'react';

/** Drawn for TradePulse on a 20-pixel grid with a 1.6 stroke, so they sit beside Lucide's icons. */
const DRAWINGS: Array<[RegExp, ReactNode]> = [
  // Trades piling up past the last one that belonged.
  [/^over|too (many|large)/i, <path key="d" d="M3 16.5h14M5 13.2h10M6.2 9.9h7.6M7.4 6.6h5.2M10 1.8v2.4M8.7 3h2.6" />],
  // Running after a candle that has already gone.
  [/fomo|chas/i, <path key="d" d="M14.5 2v2.2M14.5 11.5v2.3M12.7 4.2h3.6v7.3h-3.6zM2.5 6h5M2.5 10h6.8M2.5 14h3.8" />],
  // One arrow going the other way from the rest.
  [/against|counter/i, <path key="d" d="M4 17V8.5M1.8 10.7 4 8.5l2.2 2.2M16 17V8.5M13.8 10.7 16 8.5l2.2 2.2M10 3v10.5M7.4 11 10 13.6 12.6 11" />],
  // A stop line lifted off its old place.
  [/sl\b|stop/i, <path key="d" d="M2.5 15.500h15M2.5 8h15M10 13V3.200M7.5 5.7 10 3.200l2.5 2.5" />],
  [/revenge/i, <path key="d" d="M15.8 12.200A6.2 6.2 0 1 1 14.6 5.800M14.8 2.300v3.700h-3.700M10 6.800V10l2.2 1.6" />],
];

export const HabitIcon = ({ name, className = 'size-5' }: { name: string; className?: string }) => {
  const drawing = DRAWINGS.find(([pattern]) => pattern.test(name))?.[1] ?? (
    <path d="M10 2.5 17.5 16h-15zM10 7.500v4M10 13.600v.1" />
  );
  return (
    <svg
      viewBox="0 0 20 20"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {drawing}
    </svg>
  );
};

/** Two running totals that part ways: with the habit, and without it. */
export const HabitsArt = () => (
  <svg width="200" height="104" viewBox="0 0 200 104" fill="none" aria-hidden="true">
    <path d="M4 26h192M4 52h192M4 78h192" stroke="var(--rule)" />
    <path
      d="M6 70 32 60 58 66 84 50 110 42 136 46 162 28 194 16 194 84 162 74 136 80 110 62 84 58 58 66Z"
      fill="var(--accent)"
      fillOpacity="0.22"
    />
    <path d="M58 66 84 58 110 62 136 80 162 74 194 84" stroke="var(--rule-strong)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6 70 32 60 58 66 84 50 110 42 136 46 162 28 194 16" stroke="var(--link)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="58" cy="66" r="5" fill="var(--warn)" stroke="var(--surface)" strokeWidth="2.5" />
  </svg>
);
