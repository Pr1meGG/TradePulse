/** Running totals of a series, as it happened and with some of its places left out. */
export function whatIf(pnls: readonly number[], leftOut: readonly number[]) {
  const skip = new Set(leftOut);
  const actual: number[] = [];
  const without: number[] = [];
  let total = 0;
  let kept = 0;
  pnls.forEach((pnl, index) => {
    total += pnl;
    if (!skip.has(index)) kept += pnl;
    // Paise add up exactly only when each total is rounded.
    actual.push(Math.round(total * 100) / 100);
    without.push(Math.round(kept * 100) / 100);
  });
  return { actual, without };
}
