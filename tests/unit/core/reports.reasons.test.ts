import { describe, it, expect } from 'vitest';
import { balanceGrowth, change, compare, flowGrowth, selectedYearGrowth } from '@services/core/reports';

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

  const years = (previous: number, current: number) => [
    { year: 2024, amount: previous },
    { year: 2025, amount: current },
  ];

  it('the growth of a year is against the year before, and none without it or with 0 in both', () => {
    expect(selectedYearGrowth(years(100, 150), 2025)).toBe(50);
    expect(selectedYearGrowth(years(0, 150), 2025)).toBe(100);
    expect(selectedYearGrowth(years(0, 0), 2025)).toBe(null);
    expect(selectedYearGrowth(years(100, 150), 2024)).toBe(null);
    expect(selectedYearGrowth([], 2025)).toBe(null);
  });

  it('the growth of a flow has none after a year below 0, and the growth of a balance none after a year not above 0', () => {
    expect(flowGrowth(years(-100, 150), 2025)).toBe(null);
    expect(flowGrowth(years(0, 150), 2025)).toBe(100);
    expect(balanceGrowth(years(0, 150), 2025)).toBe(null);
    expect(balanceGrowth(years(-100, 150), 2025)).toBe(null);
    expect(balanceGrowth(years(100, -50), 2025)).toBe(-150);
  });
});
