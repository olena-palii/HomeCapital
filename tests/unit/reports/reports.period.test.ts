import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap, recordedToday } from './helpers';
import type { ExpenseServices } from './helpers';

function period(services: ExpenseServices, from: string, to: string) {
  return unwrap(services.reports.summary({ currency: 'UAH', from, to })).period;
}

describe('ExpenseReportService data months', () => {
  it("summary period starts on the 1st of the first expense's month when the range starts earlier", () => {
    const services = newReportServices();
    recordedToday(services);
    spend(services, categoryId(services), '2024-06-10', 10);
    expect(period(services, '2024-01-01', '2024-12-31')).toEqual({ from: '2024-06-01', to: '2024-12-31' });
  });

  it('summary period ends today when the range ends in the future', () => {
    const services = newReportServices();
    recordedToday(services);
    spend(services, categoryId(services), '2024-06-10', 10);
    expect(period(services, '2026-01-01', '2026-12-31')).toEqual({ from: '2026-01-01', to: '2026-10-14' });
  });

  it("summary period ends on the last day of the last expense's month when it is before today", () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2024-06-10', 10);
    spend(services, food, '2026-08-20', 10);
    expect(period(services, '2026-01-01', '2026-12-31')).toEqual({ from: '2026-01-01', to: '2026-08-31' });
  });

  it('summary period keeps a range inside the expense dates as requested', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 10);
    expect(period(services, '2025-02-15', '2025-03-20')).toEqual({ from: '2025-02-15', to: '2025-03-20' });
  });

  it('summary of a range with no overlap returns no rows, zero totals, and the requested period', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 10);
    const report = unwrap(services.reports.summary({ currency: 'UAH', from: '2030-01-01', to: '2030-12-31' }));
    expect(report.period).toEqual({ from: '2030-01-01', to: '2030-12-31' });
    expect(report.rows).toEqual([]);
    expect(report.totals).toMatchObject({ category: 'Total', total: 0, total_percent: 0, mandatory: 0, regular: 0 });
  });

  it('summary with no expenses at all returns an empty report', () => {
    const report = unwrap(
      newReportServices().reports.summary({ currency: 'UAH', from: '2026-01-01', to: '2026-12-31' }),
    );
    expect(report.period).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(report.rows).toEqual([]);
    expect(report.totals.total).toBe(0);
  });
});
