import { describe, expect, it } from 'vitest';
import { downsample, niceTicks } from '../components/dashboard/downsample';

describe('downsample', () => {
  it('leaves short series alone', () => {
    expect(downsample([3, 1, 2])).toEqual([0, 1, 2]);
  });

  it('keeps the ends, the peak and the trough of a long series', () => {
    const values = Array.from({ length: 10_000 }, (_, i) => Math.sin(i / 50) * 10);
    values[4321] = 999;
    values[7654] = -999;
    const kept = downsample(values, 600);

    expect(kept.length).toBeLessThanOrEqual(600);
    expect(kept[0]).toBe(0);
    expect(kept.at(-1)).toBe(9_999);
    expect(kept).toContain(4321);
    expect(kept).toContain(7654);
    expect(kept.every((index, i) => i === 0 || index > kept[i - 1])).toBe(true);
  });
});

describe('niceTicks', () => {
  it('covers the range with round steps through zero', () => {
    expect(niceTicks(-1200, 8300)).toEqual([0, 2500, 5000, 7500]);
    expect(niceTicks(-6000, 2000)).toEqual([-6000, -4000, -2000, 0, 2000]);
    expect(niceTicks(0, 0)).toEqual([0]);
  });
});
