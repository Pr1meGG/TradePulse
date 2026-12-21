export function formatCurrency(
  value: number | null | undefined,
  currency = 'USD',
  showPlus = false
): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }

  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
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
  return new Intl.NumberFormat('en-US', {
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
    });
  } catch {
    return isoString;
  }
}
