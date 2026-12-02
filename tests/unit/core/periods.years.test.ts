import { describe, it, expect } from 'vitest';
import { isPartialYear, previousCalendarYear, yearBounds } from '@services/core/periods';

describe('yearBounds, isPartialYear, and previousCalendarYear', () => {
  it('a whole year is not partial, and its previous year is the calendar year before', () => {
    const year = yearBounds(2025);
    expect(year).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(isPartialYear(year)).toBe(false);
    expect(previousCalendarYear(year)).toEqual({ from: '2024-01-01', to: '2024-12-31' });
  });

  it('a period that ends before December 31 is partial', () => {
    const period = { from: '2026-01-01', to: '2026-10-14' };
    expect(isPartialYear(period)).toBe(true);
    expect(previousCalendarYear(period)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('a period across years is not partial, and its previous year is the one before the year it starts in', () => {
    const period = { from: '2025-03-01', to: '2026-02-28' };
    expect(isPartialYear(period)).toBe(false);
    expect(previousCalendarYear(period)).toEqual({ from: '2024-01-01', to: '2024-12-31' });
  });
});
