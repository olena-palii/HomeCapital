import { describe, it, expect } from 'vitest';
import { change, compare, seriesGrowth } from '@services/core/reports';

describe('reports reasons', () => {
  it('compare counts a change from 0 to another value as 100%, and from 0 to 0 as 0%', () => {
    expect(compare(0, 50)).toEqual({ diff: 50, diff_percent: 100 });
    expect(compare(0, -50)).toEqual({ diff: -50, diff_percent: 100 });
    expect(compare(0, 0)).toEqual({ diff: 0, diff_percent: 0 });
  });

  it('change has no percent from a first value that is not above 0, unlike compare', () => {
    expect(change(0, 50)).toEqual({ amount: 50, percent: null });
    expect(change(-10, 50)).toEqual({ amount: 60, percent: null });
    expect(change(100, 150)).toEqual({ amount: 50, percent: 50 });
  });

  it('growth runs from the first whole year above 0 to the latest one, and has none without such a year before the latest', () => {
    expect(seriesGrowth([{ amount: 0 }, { amount: 100 }, { amount: 150 }])).toBe(50);
    expect(seriesGrowth([{ amount: 0 }, { amount: 100 }])).toBe(null);
    expect(seriesGrowth([])).toBe(null);
  });
});
