import { describe, it, expect } from 'vitest';
import { yoyWithRunRate } from '@services/core/reports';

describe('yoyWithRunRate', () => {
  it('compares a partial year by its run-rate over its whole months', () => {
    expect(
      yoyWithRunRate({ total: 1000, wholeTotal: 900, wholeMonths: 9, isPartial: true, previousYearTotal: 1000 }),
    ).toEqual({ annualized_total: 1200, previous_year_total: 1000, yoy_percent: 20 });
  });

  it('compares a whole year by its total and has no run-rate', () => {
    expect(
      yoyWithRunRate({ total: 800, wholeTotal: 800, wholeMonths: 12, isPartial: false, previousYearTotal: 1000 }),
    ).toEqual({ annualized_total: null, previous_year_total: 1000, yoy_percent: -20 });
  });

  it('has no change against a previous year not above 0', () => {
    expect(
      yoyWithRunRate({ total: 800, wholeTotal: 800, wholeMonths: 12, isPartial: false, previousYearTotal: 0 }),
    ).toEqual({ annualized_total: null, previous_year_total: null, yoy_percent: null });
    expect(
      yoyWithRunRate({ total: 800, wholeTotal: 600, wholeMonths: 6, isPartial: true, previousYearTotal: -10 }),
    ).toEqual({ annualized_total: 1200, previous_year_total: null, yoy_percent: null });
  });
});
