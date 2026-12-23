/**
 * Thin a long series for drawing: keep the first and last point, and the lowest
 * and highest of every stretch between, so no peak or trough is lost.
 * Returns indexes into the series, in order.
 */
export function downsample(values: readonly number[], maxPoints = 600): number[] {
  const count = values.length;
  if (count <= maxPoints || maxPoints < 4) return values.map((_, index) => index);

  const kept = [0];
  const buckets = Math.floor((maxPoints - 2) / 2);
  const inner = count - 2;
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = 1 + Math.floor((bucket * inner) / buckets);
    const end = 1 + Math.floor(((bucket + 1) * inner) / buckets);
    let low = start;
    let high = start;
    for (let index = start + 1; index < end; index += 1) {
      if (values[index] < values[low]) low = index;
      if (values[index] > values[high]) high = index;
    }
    kept.push(Math.min(low, high));
    if (low !== high) kept.push(Math.max(low, high));
  }
  kept.push(count - 1);
  return kept;
}

/** Evenly spaced round numbers covering a range, always including zero. */
export function niceTicks(low: number, high: number, target = 4): number[] {
  const min = Math.min(low, 0);
  const max = Math.max(high, 0);
  if (min === max) return [0];
  const rough = (max - min) / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
  const first = Math.ceil(min / step);
  const last = Math.floor(max / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
