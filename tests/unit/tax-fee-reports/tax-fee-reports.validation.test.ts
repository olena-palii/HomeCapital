import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, YEAR } from './helpers';

const PERIOD_METHODS = [
  'summary',
  'monthlyTimeline',
  'taxesByCountry',
  'bankCommissions',
  'topTaxes',
  'topCommissions',
  'topHiddenFees',
] as const;
const TOP_METHODS = ['topTaxes', 'topCommissions', 'topHiddenFees'] as const;

describe('TaxFeeReportService options', () => {
  it.each(PERIOD_METHODS)('%s rejects a currency that is not a default one', (method) => {
    const { reports } = newTaxFeeReportServices();
    expect(reports[method]({ ...YEAR, currency: 'PLN' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
    });
  });

  it.each(PERIOD_METHODS)('%s rejects a date that is not a day', (method) => {
    const { reports } = newTaxFeeReportServices();
    expect(reports[method]({ ...YEAR, to: '2025-02-30' })).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'Invalid date to: 2025-02-30. Expected format: YYYY-MM-DD' }],
    });
  });

  it.each(PERIOD_METHODS)('%s rejects a period out of order', (method) => {
    const { reports } = newTaxFeeReportServices();
    expect(reports[method]({ ...YEAR, from: '2025-05-02', to: '2025-05-01' })).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'Date from cannot be later than date to' }],
    });
  });

  it.each(['history', 'trends'] as const)(
    '%s rejects a currency that is not a default one and a range of years out of order',
    (method) => {
      const { reports } = newTaxFeeReportServices();
      expect(reports[method]({ currency: 'PLN', from: 2025, to: 2024, selected_year: 2025 })).toEqual({
        ok: false,
        issues: [
          { field: 'currency', message: 'Currency PLN is not a default currency' },
          { field: 'from', message: 'Year from cannot be later than year to' },
        ],
      });
    },
  );

  it.each(TOP_METHODS)('%s rejects a limit below 1 or above 50', (method) => {
    const { reports } = newTaxFeeReportServices();
    for (const limit of [0, 51, 2.5])
      expect(reports[method]({ ...YEAR, limit })).toEqual({
        ok: false,
        issues: [{ field: 'limit', message: `Invalid limit: ${limit}. Expected format: a whole number from 1 to 50` }],
      });
  });
});
