import { describe, it, expect } from 'vitest';
import { summarizeRateQuality } from '@services/core/reports';

describe('summarizeRateQuality', () => {
  it('counts the matches, the exact percent, and the currencies without a rate, A to Z', () => {
    expect(
      summarizeRateQuality([
        { original_currency: 'EUR', rate_match: 'exact', count: 6 },
        { original_currency: 'USD', rate_match: 'nearest', count: 1 },
        { original_currency: 'PLN', rate_match: 'missing', count: 2 },
        { original_currency: 'USD', rate_match: 'exact', count: 1 },
        { original_currency: 'GBP', rate_match: 'missing', count: 1 },
        { original_currency: 'CHF', rate_match: 'cross', count: 1 },
      ]),
    ).toEqual({
      unconverted: { count: 3, currencies: ['GBP', 'PLN'] },
      rate_matches: { exact: 7, nearest: 1, cross: 1, missing: 3, exact_percent: 58.333333333333336 },
    });
  });

  it('without records nothing is unconverted and the exact percent is 0', () => {
    expect(summarizeRateQuality([])).toEqual({
      unconverted: { count: 0, currencies: [] },
      rate_matches: { exact: 0, nearest: 0, cross: 0, missing: 0, exact_percent: 0 },
    });
  });
});
