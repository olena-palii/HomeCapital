import { describe, it, expect } from 'vitest';
import { categoryId, newReportServices, spend, unwrap } from './helpers';

describe('ExpenseReportService.trailingMonthlyAverage', () => {
  it('is the spending of the last 12 whole months and its average per month', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2025-09-30', 9999);
    spend(services, food, '2025-10-01', 1200);
    spend(services, food, '2026-03-15', 600);
    spend(services, food, '2026-09-30', 600);
    spend(services, food, '2026-10-01', 9999);
    expect(unwrap(services.reports.trailingMonthlyAverage('2026-10-14', 'UAH'))).toEqual({
      period: { from: '2025-10-01', to: '2026-09-30', months: 12 },
      total: 2400,
      monthly_average: 200,
      mandatory: 0,
      mandatory_monthly_average: 0,
      unconverted: { count: 0, currencies: [] },
    });
  });

  it('also gives the mandatory expenses of its months and their average per month', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2025-09-30', 9999, { mandatory: true });
    spend(services, food, '2025-10-01', 1200, { mandatory: true });
    spend(services, food, '2026-03-15', 600);
    spend(services, food, '2026-04-15', -240, { mandatory: true });
    spend(services, food, '2026-10-01', 9999, { mandatory: true });
    expect(unwrap(services.reports.trailingMonthlyAverage('2026-10-14', 'UAH'))).toMatchObject({
      total: 1560,
      monthly_average: 130,
      mandatory: 960,
      mandatory_monthly_average: 80,
    });
  });

  it('takes another number of months', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2026-06-30', 9999);
    spend(services, food, '2026-07-01', 300);
    spend(services, food, '2026-09-30', 600);
    expect(unwrap(services.reports.trailingMonthlyAverage('2026-09-30', 'UAH', 3))).toMatchObject({
      period: { from: '2026-07-01', to: '2026-09-30', months: 3 },
      total: 900,
      monthly_average: 300,
    });
  });

  it('names the expenses without a rate', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2026-05-10', 1200);
    spend(services, food, '2026-05-10', 50, { original_currency: 'PLN' });
    spend(services, food, '2026-06-10', 50, { original_currency: 'GBP' });
    expect(unwrap(services.reports.trailingMonthlyAverage('2026-10-14', 'UAH'))).toMatchObject({
      total: 1200,
      monthly_average: 100,
      unconverted: { count: 2, currencies: ['GBP', 'PLN'] },
    });
  });

  it('rejects a currency that is not default and a day that is not a date', () => {
    const services = newReportServices();
    const issues = (asOf: string, currency: string) => {
      const res = services.reports.trailingMonthlyAverage(asOf, currency);
      return res.ok ? [] : res.issues;
    };
    expect(issues('2026-10-14', 'PLN')).toEqual([
      { field: 'currency', message: 'Currency PLN is not a default currency' },
    ]);
    expect(issues('2026-02-30', 'UAH')).toEqual([
      { field: 'as_of', message: 'Invalid date: 2026-02-30. Expected format: YYYY-MM-DD' },
    ]);
  });

  it('rejects a number of months that is not a whole number of 1 or more', () => {
    const services = newReportServices();
    for (const months of [0, -3, 1.5]) {
      const res = services.reports.trailingMonthlyAverage('2026-10-14', 'UAH', months);
      expect(res.ok ? [] : res.issues).toEqual([
        { field: 'months', message: `Invalid months: ${months}. Expected format: a whole number of 1 or more` },
      ]);
    }
  });
});
