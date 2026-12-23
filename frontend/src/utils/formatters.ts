let amountsHidden = false;

/** Mask rupee amounts everywhere, for sharing a screen. Set by usePreferencesStore. */
export function setAmountsHidden(hidden: boolean): void {
  amountsHidden = hidden;
}

let bookTimezone: string | undefined;

/** Dates and times are shown on the open book's clock, the one its calendar uses. */
export function setBookTimezone(timeZone: string | undefined): void {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    bookTimezone = timeZone;
  } catch {
    bookTimezone = 'UTC'; // As the server treats a timezone it does not know.
  }
}

const maskedAmount = (value: number) => `${value < 0 ? '-' : ''}₹••••`;

export function formatCurrency(
  value: number | null | undefined,
  _currency = 'INR',
  showPlus = false
): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }

  const formatted = amountsHidden
    ? maskedAmount(value)
    : new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);

  if (showPlus && value > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

export function formatPercent(
  value: number | null | undefined,
  decimals = 2,
  showPlus = false
): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }

  const formatted = `${value.toFixed(decimals)}%`;
  if (showPlus && value > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

export function formatNumber(
  value: number | null | undefined,
  decimals = 2
): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || isNaN(seconds) || seconds < 0) {
    return '—';
  }
  if (seconds === 0) return '< 1s';

  const mins = Math.floor(seconds / 60);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);

  if (days > 0) {
    const remHrs = hrs % 24;
    return `${days}d ${remHrs}h`;
  }
  if (hrs > 0) {
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  if (mins > 0) {
    const remSecs = seconds % 60;
    return `${mins}m ${remSecs}s`;
  }
  return `${seconds}s`;
}

export function formatPrice(
  value: number | null | undefined,
  maxDecimals = 5
): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: bookTimezone,
    });
  } catch {
    return isoString;
  }
}

/** Axis label in Indian units: ₹7.5k, ₹1.2L, ₹3Cr. */
export function formatCompactInr(value: number): string {
  if (amountsHidden) return maskedAmount(value);
  const abs = Math.abs(value);
  const [divisor, unit] =
    abs >= 1e7 ? [1e7, 'Cr'] : abs >= 1e5 ? [1e5, 'L'] : abs >= 1e3 ? [1e3, 'k'] : [1, ''];
  const digits = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(abs / divisor);
  return `${value < 0 ? '-' : ''}₹${digits}${unit}`;
}

/** Short day label, e.g. "18 Dec" or "18 Dec 2026". */
export function formatDay(isoString: string, withYear = false): string {
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    // A plain day has no clock to move it.
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(isoString) ? 'UTC' : bookTimezone,
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

/** 24-hour time without seconds, e.g. "13:30". */
export function formatTime(isoString: string): string {
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: bookTimezone });
}

function zonedInstant(clock: string, timeZone: string): number {
  const wallClock = Date.parse(`${clock}Z`);
  const offsetAt = (instant: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).formatToParts(instant);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    return (
      Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) -
      instant
    );
  };
  // Second pass settles days on which the clocks change.
  const firstGuess = wallClock - offsetAt(wallClock);
  return wallClock - offsetAt(firstGuess);
}

/** UTC bounds of a calendar day (YYYY-MM-DD) as experienced in `timeZone`. */
export function zonedDayRange(date: string, timeZone: string): { start: string; end: string } {
  const nextDay = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return {
    start: new Date(zonedInstant(`${date}T00:00:00`, timeZone)).toISOString(),
    // The API stores microseconds, so close the last millisecond too.
    end: new Date(zonedInstant(`${nextDay}T00:00:00`, timeZone) - 1).toISOString().replace('.999Z', '.999999Z'),
  };
}

/** The calendar day (YYYY-MM-DD) an instant falls on in `timeZone`. */
export function zonedDay(instant: string | Date, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}

/** An instant as a date and time field shows it, on the book's clock. */
export function toClockInput(instant: string | null | undefined): string {
  const date = new Date(instant ?? NaN);
  if (isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: bookTimezone });
  return `${zonedDay(date, bookTimezone)}T${time}`;
}

/** The instant a date and time field stands for, on the book's clock. */
export function fromClockInput(clock: string): string | null {
  const instant = bookTimezone ? zonedInstant(clock, bookTimezone) : Date.parse(clock);
  return isNaN(instant) ? null : new Date(instant).toISOString();
}

/** A note of several lines, for a place that has room for one. */
export const oneLine = (note: string): string => note.trim().split(/\s*\n\s*/).join(' · ');
