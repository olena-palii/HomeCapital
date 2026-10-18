import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap, recordedToday } from './helpers';

describe('ExpenseReportService.history', () => {
  it('returns one point per year with total, mandatory, non_mandatory, regular, and non_regular, oldest first', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2025-03-10', 100, { mandatory: true, regular: false });
    spend(services, rent, '2025-04-10', 900, { mandatory: false, regular: true });
    spend(services, food, '2026-03-10', 50, { mandatory: true, regular: true });
    const points = unwrap(services.reports.history({ currency: 'UAH' }));
    expect(points).toEqual([
      expect.objectContaining({
        year: 2025,
        total: 1000,
        mandatory: 100,
        non_mandatory: 900,
        regular: 900,
        non_regular: 100,
      }),
      expect.objectContaining({ year: 2026, total: 50, mandatory: 50, non_mandatory: 0, regular: 50, non_regular: 0 }),
    ]);
  });

  it("starts the first year on the first expense's month and ends the current year today", () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services);
    spend(services, food, '2024-06-10', 1);
    spend(services, food, '2026-03-10', 1);
    const periods = unwrap(services.reports.history({ currency: 'UAH' })).map((p) => [p.year, p.from, p.to]);
    expect(periods).toEqual([
      [2024, '2024-06-01', '2024-12-31'],
      [2026, '2026-01-01', '2026-10-14'],
    ]);
  });

  it("ends the current year on the last expense's month when later expenses are not loaded yet", () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2025-03-10', 1);
    spend(services, food, '2026-08-20', 1);
    const points = unwrap(services.reports.history({ currency: 'UAH' }));
    expect(points[points.length - 1]).toMatchObject({ year: 2026, from: '2026-01-01', to: '2026-08-31' });
  });

  it('returns a year whose expenses are all unconverted with amounts of 0', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2024-06-10', 10, { original_currency: 'CZK' });
    spend(services, food, '2025-06-10', 10);
    expect(unwrap(services.reports.history({ currency: 'UAH' }))[0]).toMatchObject({
      year: 2024,
      total: 0,
      mandatory: 0,
      non_mandatory: 0,
      regular: 0,
      non_regular: 0,
    });
  });

  it('rejects a currency that is not default', () => {
    const res = newReportServices().reports.history({ currency: 'PLN' });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Currency PLN is not a default currency' }],
    });
  });
});
