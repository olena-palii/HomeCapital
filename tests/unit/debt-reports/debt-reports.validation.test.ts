import { describe, it, expect } from 'vitest';
import { debtReportSetup, YEAR } from './helpers';

const PERIOD_METHODS = ['summary', 'monthlyTimeline', 'openDebts', 'closedDebts'] as const;

describe('DebtReportService options', () => {
  it.each(PERIOD_METHODS)('%s rejects a currency that is not a default one', (method) => {
    const { reports } = debtReportSetup();
    expect(reports[method]({ ...YEAR, currency: 'PLN' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
    });
  });

  it.each(PERIOD_METHODS)('%s rejects a date that is not a day', (method) => {
    const { reports } = debtReportSetup();
    expect(reports[method]({ ...YEAR, to: '2025-02-30' })).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'Invalid date to: 2025-02-30. Expected format: YYYY-MM-DD' }],
    });
  });

  it.each(PERIOD_METHODS)('%s rejects a period out of order', (method) => {
    const { reports } = debtReportSetup();
    expect(reports[method]({ ...YEAR, from: '2025-05-02', to: '2025-05-01' })).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'Date from cannot be later than date to' }],
    });
  });

  it.each(['history', 'trends'] as const)(
    '%s rejects a currency that is not a default one, a range of years out of order, and a current period that is not a day',
    (method) => {
      const { reports } = debtReportSetup();
      expect(reports[method]({ currency: 'PLN', from: 2025, to: 2024, selected_year: 2025 })).toEqual({
        ok: false,
        issues: [
          { field: 'currency', message: 'Currency PLN is not a default currency' },
          { field: 'from', message: 'Year from cannot be later than year to' },
        ],
      });
      const result = reports[method]({
        currency: 'EUR',
        from: 2024,
        to: 2025,
        selected_year: 2025,
        current_period: { from: '2025-01-01', to: '2025-02-30' },
      });
      expect(result).toEqual({
        ok: false,
        issues: [{ field: 'current_period.to', message: 'Invalid date to: 2025-02-30. Expected format: YYYY-MM-DD' }],
      });
    },
  );
});
