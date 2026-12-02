import { describe, it, expect } from 'vitest';
import { categoryId, newReportServices, spend } from './helpers';

describe('ExpenseReportService.totals and totalsBy', () => {
  it('totals gives the spending of a period, refunds with their sign, and names the expenses without a rate', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2025-12-31', 9999);
    const paid = spend(services, food, '2026-01-10', 1000);
    spend(services, food, '2026-02-10', -200, { refund_of_id: paid.id });
    spend(services, food, '2026-03-10', 50, { original_currency: 'PLN' });
    spend(services, food, '2026-06-30', 300);
    spend(services, food, '2026-07-01', 9999);
    expect(services.reports.totals({ from: '2026-01-01', to: '2026-06-30' }, 'UAH')).toEqual({
      total: 1100,
      unconverted: { count: 1, currencies: ['PLN'] },
    });
  });

  it('totalsBy splits a period by month and by year, only where there are expenses, and adds up to totals', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2024-11-30', 9999);
    spend(services, food, '2024-12-01', 400);
    const paid = spend(services, food, '2025-01-10', 1000);
    spend(services, food, '2025-01-20', -200, { refund_of_id: paid.id });
    spend(services, food, '2025-03-10', 50, { original_currency: 'PLN' });
    spend(services, food, '2025-03-11', 300);
    spend(services, food, '2025-05-02', 20, { original_currency: 'GBP' });
    spend(services, food, '2025-05-03', 9999);
    const period = { from: '2024-12-01', to: '2025-05-02' };
    const months = services.reports.totalsBy(period, 'UAH', 'month');
    expect(months).toEqual(
      new Map([
        ['2024-12', { total: 400, unconverted: { count: 0, currencies: [] } }],
        ['2025-01', { total: 800, unconverted: { count: 0, currencies: [] } }],
        ['2025-03', { total: 300, unconverted: { count: 1, currencies: ['PLN'] } }],
        ['2025-05', { total: 0, unconverted: { count: 1, currencies: ['GBP'] } }],
      ]),
    );
    const years = services.reports.totalsBy(period, 'UAH', 'year');
    expect(years).toEqual(
      new Map([
        ['2024', { total: 400, unconverted: { count: 0, currencies: [] } }],
        ['2025', { total: 1100, unconverted: { count: 2, currencies: ['GBP', 'PLN'] } }],
      ]),
    );
    const totals = services.reports.totals(period, 'UAH');
    for (const split of [months, years]) {
      const parts = [...split.values()];
      expect(parts.reduce((sum, part) => sum + part.total, 0)).toBe(totals.total);
      expect(parts.reduce((sum, part) => sum + part.unconverted.count, 0)).toBe(totals.unconverted.count);
    }
  });
});
