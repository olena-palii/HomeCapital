import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap, recordedToday } from './helpers';
import type { ExpenseServices } from './helpers';

const Y2024 = { from: '2024-01-01', to: '2024-12-31' };
const Y2025 = { from: '2025-01-01', to: '2025-12-31' };
const Y2026 = { from: '2026-01-01', to: '2026-12-31' };

function compare(services: ExpenseServices, first = Y2024, second = Y2025) {
  return unwrap(services.reports.comparison({ currency: 'UAH', first, second }));
}

describe('ExpenseReportService.comparison', () => {
  it('returns first, second, diff, and diff_percent per category', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-10', 1200);
    spend(services, food, '2025-01-10', 1500);
    expect(compare(services).rows).toEqual([
      expect.objectContaining({
        category_id: food,
        category: 'Food',
        first: 1200,
        second: 1500,
        diff: 300,
        diff_percent: 25,
      }),
    ]);
  });

  it('returns first_monthly, second_monthly, monthly_diff, and monthly_diff_percent over whole months', () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-10', 1200);
    spend(services, food, '2025-01-10', 1800);
    expect(compare(services).rows[0]).toMatchObject({
      first_monthly: 100,
      second_monthly: 150,
      monthly_diff: 50,
      monthly_diff_percent: 50,
    });
  });

  it('of a full year and the current year divides each side by its own months', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2025-01-10', 1200);
    spend(services, food, '2026-01-10', 900);
    spend(services, food, '2026-10-05', 5000);
    expect(compare(services, Y2025, Y2026).rows[0]).toMatchObject({
      first: 1200,
      second: 5900,
      first_monthly: 100,
      second_monthly: 100,
      monthly_diff: 0,
      monthly_diff_percent: 0,
    });
  });

  it('returns 0 for a category missing from one side', () => {
    const services = newReportServices();
    recordedToday(services);
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2024-01-10', 1200);
    spend(services, rent, '2025-01-10', 2400);
    const rows = compare(services).rows;
    expect(rows.find((r) => r.category === 'Food')).toMatchObject({
      first: 1200,
      second: 0,
      first_monthly: 100,
      second_monthly: 0,
    });
    expect(rows.find((r) => r.category === 'Rent')).toMatchObject({
      first: 0,
      second: 2400,
      first_monthly: 0,
      second_monthly: 200,
    });
  });

  it('returns diff_percent 0 when the first side is 0', () => {
    const services = newReportServices();
    recordedToday(services);
    spend(services, categoryId(services, 'Rent'), '2025-01-10', 2400);
    expect(compare(services).rows[0]).toMatchObject({
      diff: 2400,
      diff_percent: 0,
      monthly_diff: 200,
      monthly_diff_percent: 0,
    });
  });

  it('of the same range twice returns diff 0 everywhere', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2025-01-10', 1200);
    const report = compare(services, Y2025, Y2025);
    for (const row of [...report.rows, report.totals]) {
      expect(row).toMatchObject({ diff: 0, diff_percent: 0, monthly_diff: 0, monthly_diff_percent: 0 });
    }
  });

  it('sorts rows by category name', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Rent'), '2024-01-10', 9000);
    spend(services, categoryId(services, 'Books'), '2025-01-10', 10);
    spend(services, categoryId(services, 'Food'), '2024-01-10', 500);
    expect(compare(services).rows.map((r) => r.category)).toEqual(['Books', 'Food', 'Rent']);
  });

  it('totals row covers all categories', () => {
    const services = newReportServices();
    recordedToday(services);
    spend(services, categoryId(services, 'Food'), '2024-01-10', 1200);
    spend(services, categoryId(services, 'Rent'), '2025-01-10', 2400);
    expect(compare(services).totals).toEqual({
      category_id: null,
      category: 'Total',
      first: 1200,
      second: 2400,
      diff: 1200,
      diff_percent: 100,
      first_monthly: 100,
      second_monthly: 200,
      monthly_diff: 100,
      monthly_diff_percent: 100,
    });
  });

  it("returns each side's period inside the data months and its whole-months period", () => {
    const services = newReportServices();
    recordedToday(services);
    spend(services, categoryId(services), '2024-06-10', 1);
    const report = compare(services, Y2024, Y2026);
    expect(report.first).toEqual({
      from: '2024-06-01',
      to: '2024-12-31',
      monthly: { from: '2024-06-01', to: '2024-12-31', months: 7 },
    });
    expect(report.second).toEqual({
      from: '2026-01-01',
      to: '2026-10-14',
      monthly: { from: '2026-01-01', to: '2026-09-30', months: 9 },
    });
  });

  it('reports date issues under first.from and second.to', () => {
    const res = newReportServices().reports.comparison({
      currency: 'UAH',
      first: { from: '', to: '2025-12-31' },
      second: { from: '2025-01-01', to: '2025-02-30' },
    });
    expect(res).toEqual({
      ok: false,
      issues: [
        { field: 'first.from', message: 'Date from is required' },
        { field: 'second.to', message: 'Invalid date to: 2025-02-30. Expected format: YYYY-MM-DD' },
      ],
    });
  });
});
