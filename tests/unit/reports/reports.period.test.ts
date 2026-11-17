import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';

describe('ExpenseReportService period', () => {
  it('summary returns the requested range as its period', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 10);
    const report = unwrap(services.reports.summary({ currency: 'UAH', from: '2024-01-01', to: '2024-12-31' }));
    expect(report.period).toEqual({ from: '2024-01-01', to: '2024-12-31' });
    expect(report.totals.total).toBe(10);
  });

  it('summary of a range without expenses returns no rows, zero totals, and the requested period', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 10);
    const report = unwrap(services.reports.summary({ currency: 'UAH', from: '2030-01-01', to: '2030-12-31' }));
    expect(report.period).toEqual({ from: '2030-01-01', to: '2030-12-31' });
    expect(report.rows).toEqual([]);
    expect(report.totals).toMatchObject({ category: 'Total', total: 0, total_percent: 0, mandatory: 0, regular: 0 });
  });

  it('summary with no records at all returns no rows, zero totals, and the requested period', () => {
    const report = unwrap(
      newReportServices().reports.summary({ currency: 'UAH', from: '2026-01-01', to: '2026-12-31' }),
    );
    expect(report.period).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(report.rows).toEqual([]);
    expect(report.totals.total).toBe(0);
  });
});
