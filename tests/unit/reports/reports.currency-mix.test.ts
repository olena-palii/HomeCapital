import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, rate, unwrap } from './helpers';

describe('ExpenseReportService.currencyMix', () => {
  it('groups converted spending by original currency sorted by amount desc then currency A-Z', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    rate(services, '2026-03-01', 'EUR', 'UAH', 40);
    rate(services, '2026-03-01', 'USD', 'UAH', 40);
    spend(services, food, '2026-03-01', 600);
    spend(services, food, '2026-03-01', 5, { original_currency: 'USD' });
    spend(services, food, '2026-03-05', 5, { original_currency: 'EUR' });
    // Unconverted CZK expense: excluded from rows, counted in rate_matches.missing.
    spend(services, food, '2026-03-06', 100, { original_currency: 'CZK' });

    const report = unwrap(services.reports.currencyMix({ currency: 'UAH', from: '2026-01-01', to: '2026-12-31' }));
    expect(report.period).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(report.rows).toEqual([
      { currency: 'UAH', amount: 600, percent: 60, count: 1 },
      { currency: 'EUR', amount: 200, percent: 20, count: 1 },
      { currency: 'USD', amount: 200, percent: 20, count: 1 },
    ]);
    expect(report.rate_matches).toEqual({
      exact: 2,
      nearest: 1,
      cross: 0,
      missing: 1,
      exact_percent: 50,
    });
  });

  it('excludes a currency whose expenses are all unconverted and handles empty periods', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-03-01', 50, { original_currency: 'CZK' });
    const withMissingOnly = unwrap(
      services.reports.currencyMix({ currency: 'UAH', from: '2026-01-01', to: '2026-12-31' }),
    );
    expect(withMissingOnly.rows).toEqual([]);
    expect(withMissingOnly.rate_matches).toEqual({ exact: 0, nearest: 0, cross: 0, missing: 1, exact_percent: 0 });

    const empty = unwrap(services.reports.currencyMix({ currency: 'UAH', from: '2020-01-01', to: '2020-12-31' }));
    expect(empty.rows).toEqual([]);
    expect(empty.rate_matches).toEqual({ exact: 0, nearest: 0, cross: 0, missing: 0, exact_percent: 0 });
  });
});
