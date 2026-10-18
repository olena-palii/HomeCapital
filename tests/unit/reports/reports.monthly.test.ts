import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap, recordedToday } from './helpers';
import type { ExpenseServices } from './helpers';

function monthly(services: ExpenseServices, from: string, to: string) {
  return unwrap(services.reports.monthlySummary({ currency: 'UAH', from, to }));
}

describe('ExpenseReportService.monthlySummary', () => {
  it('of a full year divides every amount by 12', () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2025-03-10', 1200, { mandatory: true, regular: false });
    spend(services, food, '2025-08-10', 2400, { mandatory: false, regular: true });
    const report = monthly(services, '2025-01-01', '2025-12-31');
    expect(report.rows[0]).toMatchObject({
      total: 300,
      mandatory: 100,
      non_mandatory: 200,
      regular: 200,
      non_regular: 100,
    });
    expect(report.totals).toMatchObject({ total: 300, mandatory: 100 });
  });

  it('of the current year drops the current month and divides by the complete months', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2026-02-10', 900);
    spend(services, food, '2026-10-05', 5000);
    expect(monthly(services, '2026-01-01', '2026-12-31').totals.total).toBe(100);
  });

  it('of a range starting mid-month starts on the next month', () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2025-06-20', 5000);
    spend(services, food, '2025-07-10', 600);
    const report = monthly(services, '2025-06-15', '2025-12-31');
    expect(report.period).toEqual({ from: '2025-07-01', to: '2025-12-31', months: 6 });
    expect(report.totals.total).toBe(100);
  });

  it('narrows across a year boundary on both ends', () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2025-06-10', 1200);
    expect(monthly(services, '2024-12-10', '2026-01-20').period).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
      months: 12,
    });
  });

  it("counts the first expense's month as complete", () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-06-10', 700);
    const report = monthly(services, '2024-01-01', '2024-12-31');
    expect(report.period).toEqual({ from: '2024-06-01', to: '2024-12-31', months: 7 });
    expect(report.totals.total).toBe(100);
  });

  it('of a range without a whole month keeps the range inside the data months and counts the months it touches', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2025-03-20', 100);
    spend(services, food, '2025-04-05', 100);
    const report = monthly(services, '2025-03-15', '2025-04-10');
    expect(report.period).toEqual({ from: '2025-03-15', to: '2025-04-10', months: 2 });
    expect(report.totals.total).toBe(100);
  });

  it('keeps the percentages of the summary', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2025-03-10', 200, { mandatory: true });
    spend(services, categoryId(services, 'Rent'), '2025-03-10', 800, { regular: true });
    const range = { currency: 'UAH', from: '2025-01-01', to: '2025-12-31' };
    const percents = (
      rows: { category: string; total_percent: number; mandatory_percent: number; regular_percent: number }[],
    ) => rows.map((r) => [r.category, r.total_percent, r.mandatory_percent, r.regular_percent]);
    expect(percents(unwrap(services.reports.monthlySummary(range)).rows)).toEqual(
      percents(unwrap(services.reports.summary(range)).rows),
    );
  });

  it('returns the narrowed period with months', () => {
    const services = newReportServices();
    recordedToday(services);
    spend(services, categoryId(services), '2024-06-10', 1);
    expect(monthly(services, '2026-01-01', '2026-12-31').period).toEqual({
      from: '2026-01-01',
      to: '2026-09-30',
      months: 9,
    });
  });

  it('of an empty range returns zero amounts and months 0', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 1);
    const report = monthly(services, '2030-01-01', '2030-12-31');
    expect(report.period).toEqual({ from: '2030-01-01', to: '2030-12-31', months: 0 });
    expect(report.rows).toEqual([]);
    expect(report.totals.total).toBe(0);
  });
});
