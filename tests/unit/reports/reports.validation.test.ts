import { describe, it, expect } from 'vitest';
import { newReportServices } from './helpers';
import type { SummaryOptions } from '@services';

const YEAR = { currency: 'UAH', from: '2026-01-01', to: '2026-12-31' };

function issues(options: Partial<SummaryOptions>) {
  const res = newReportServices().reports.summary(options as SummaryOptions);
  return res.ok ? [] : res.issues;
}

describe('ExpenseReportService validation', () => {
  it('summary rejects a missing currency with "Currency is required"', () => {
    expect(issues({ ...YEAR, currency: undefined })).toEqual([{ field: 'currency', message: 'Currency is required' }]);
  });

  it('summary rejects a currency that is not default with "Currency PLN is not a default currency"', () => {
    expect(issues({ ...YEAR, currency: 'PLN' })).toEqual([
      { field: 'currency', message: 'Currency PLN is not a default currency' },
    ]);
  });

  it('summary rejects a missing from and to with "Date from is required"', () => {
    expect(issues({ currency: 'UAH' })).toEqual([
      { field: 'from', message: 'Date from is required' },
      { field: 'to', message: 'Date to is required' },
    ]);
  });

  it('summary rejects a date that is not a real calendar day', () => {
    expect(issues({ ...YEAR, to: '2026-02-30' })).toEqual([
      { field: 'to', message: 'Invalid date to: 2026-02-30. Expected format: YYYY-MM-DD' },
    ]);
  });

  it('summary rejects from later than to with "Date from cannot be later than date to"', () => {
    expect(issues({ ...YEAR, from: '2026-05-02', to: '2026-05-01' })).toEqual([
      { field: 'from', message: 'Date from cannot be later than date to' },
    ]);
  });

  it('summary accepts to in the future', () => {
    expect(newReportServices().reports.summary({ ...YEAR, to: '2030-12-31' }).ok).toBe(true);
  });

  it.each(['monthlyTimeline', 'currencyMix', 'topExpenses'] as const)(
    '%s validates currency and date range like summary',
    (method) => {
      const reports = newReportServices().reports;
      expect(reports[method]({ currency: 'PLN', from: '2026-01-01', to: '2026-12-31' })).toEqual({
        ok: false,
        issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
      });
      expect(reports[method]({ currency: 'UAH', from: '2026-05-02', to: '2026-05-01' })).toEqual({
        ok: false,
        issues: [{ field: 'from', message: 'Date from cannot be later than date to' }],
      });
    },
  );

  it.each(['history', 'categoryHistory'] as const)(
    '%s validates optional current_period under current_period.* prefix',
    (method) => {
      const reports = newReportServices().reports;
      expect(
        reports[method]({
          currency: 'UAH',
          from: 2025,
          to: 2026,
          current_period: { from: '2026-06-01', to: '2026-05-01' },
        }),
      ).toEqual({
        ok: false,
        issues: [{ field: 'current_period.from', message: 'Date from cannot be later than date to' }],
      });
    },
  );
});
