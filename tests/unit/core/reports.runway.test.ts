import { describe, it, expect } from 'vitest';
import { runwayFromMonthly } from '@services/core/reports';

describe('runwayFromMonthly', () => {
  it('gives the whole months the capital lasts, as years and months', () => {
    expect(runwayFromMonthly(100_000, 3_000)).toEqual({ total_months: 33, years: 2, months: 9 });
    expect(runwayFromMonthly(36_000, 3_000)).toEqual({ total_months: 12, years: 1, months: 0 });
  });

  it('gives none without expenses', () => {
    expect(runwayFromMonthly(100_000, 0)).toBeNull();
    expect(runwayFromMonthly(100_000, -5)).toBeNull();
  });

  it('gives zeros without capital', () => {
    expect(runwayFromMonthly(0, 3_000)).toEqual({ total_months: 0, years: 0, months: 0 });
    expect(runwayFromMonthly(-500, 3_000)).toEqual({ total_months: 0, years: 0, months: 0 });
  });
});
