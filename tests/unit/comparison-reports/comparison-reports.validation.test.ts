import { describe, it, expect } from 'vitest';
import { comparisonSetup, YEARS } from './helpers';

const METHODS = ['cashFlow', 'capital'] as const;

describe('ComparisonReportService options', () => {
  it.each(METHODS)('%s rejects a currency that is not a default one', (method) => {
    const { comparisons } = comparisonSetup();
    expect(comparisons[method]({ ...YEARS, currency: 'PLN' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
    });
  });

  it.each(METHODS)('%s rejects a date that is not a day under first. or second.', (method) => {
    const { comparisons } = comparisonSetup();
    expect(
      comparisons[method]({
        ...YEARS,
        first: { from: '', to: '2024-12-31' },
        second: { from: '2025-01-01', to: '2025-02-30' },
      }),
    ).toEqual({
      ok: false,
      issues: [
        { field: 'first.from', message: 'Date from is required' },
        { field: 'second.to', message: 'Invalid date to: 2025-02-30. Expected format: YYYY-MM-DD' },
      ],
    });
  });

  it.each(METHODS)('%s rejects a range out of order under its side', (method) => {
    const { comparisons } = comparisonSetup();
    expect(comparisons[method]({ ...YEARS, second: { from: '2025-05-02', to: '2025-05-01' } })).toEqual({
      ok: false,
      issues: [{ field: 'second.from', message: 'Date from cannot be later than date to' }],
    });
  });
});
