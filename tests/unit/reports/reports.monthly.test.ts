import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';
import type { ExpenseServices } from './helpers';
import { UNKNOWN_CATEGORY_ID } from '@services';

function monthly(services: ExpenseServices, from: string, to: string) {
  return unwrap(services.reports.monthlySummary({ currency: 'UAH', from, to }));
}

describe('ExpenseReportService.monthlySummary', () => {
  it('has no Unknown row when its total is 0, and has one when it is not', () => {
    const services = newReportServices();
    spend(services, UNKNOWN_CATEGORY_ID, '2025-03-10', 0);
    expect(monthly(services, '2025-01-01', '2025-12-31').rows).toEqual([]);
    spend(services, UNKNOWN_CATEGORY_ID, '2025-04-10', 1200);
    expect(monthly(services, '2025-01-01', '2025-12-31').rows).toEqual([
      expect.objectContaining({ category: 'Unknown', total: 100 }),
    ]);
  });

  it('rows carry their category color', () => {
    const services = newReportServices();
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    spend(services, food, '2025-03-10', 1200);
    const report = monthly(services, '2025-01-01', '2025-12-31');
    expect(report.rows[0].color).toBe('#16a34a');
    expect(report.totals.color).toBeNull();
  });

  it('of a full year divides every amount by 12', () => {
    const services = newReportServices();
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

  it('of a past year whose expenses stop in August averages over 12 months', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2025-01-05', 600);
    spend(services, food, '2025-08-10', 600);
    const report = monthly(services, '2025-01-01', '2025-12-31');
    expect(report.period).toEqual({ from: '2025-01-01', to: '2025-12-31', months: 12 });
    expect(report.totals.total).toBe(100);
  });

  it('of a range ending today averages over the months up to the end of the last whole month', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2026-02-10', 900);
    spend(services, food, '2026-10-05', 5000);
    const report = monthly(services, '2026-01-01', '2026-10-14');
    expect(report.period).toEqual({ from: '2026-01-01', to: '2026-09-30', months: 9 });
    expect(report.totals.total).toBe(100);
  });

  it('of a range inside one unfinished month counts 1 month', () => {
    const services = newReportServices(() => new Date(2026, 0, 15, 12, 0, 0));
    const food = categoryId(services, 'Food');
    spend(services, food, '2025-05-01', 1);
    spend(services, food, '2026-01-10', 300);
    const report = monthly(services, '2026-01-01', '2026-01-15');
    expect(report.period).toEqual({ from: '2026-01-01', to: '2026-01-15', months: 1 });
    expect(report.totals.total).toBe(300);
  });

  it('of a range starting mid-month starts on the next month', () => {
    const services = newReportServices();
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
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-05', 1);
    spend(services, food, '2025-06-10', 1200);
    expect(monthly(services, '2024-12-10', '2026-01-20').period).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
      months: 12,
    });
  });

  it('of a range starting on the 1st of a month averages over its months', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-06-10', 700);
    const report = monthly(services, '2024-06-01', '2024-12-31');
    expect(report.period).toEqual({ from: '2024-06-01', to: '2024-12-31', months: 7 });
    expect(report.totals.total).toBe(100);
  });

  it('of a range without a whole month keeps the range and counts the months it touches', () => {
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
    spend(services, categoryId(services, 'Food'), '2025-03-10', 240, { mandatory: true });
    spend(services, categoryId(services, 'Rent'), '2025-03-10', 960, { regular: true });
    const range = { currency: 'UAH', from: '2025-01-01', to: '2025-12-31' };
    const percents = (
      rows: {
        category: string;
        total_percent: number | null;
        mandatory_percent: number | null;
        regular_percent: number | null;
      }[],
    ) => rows.map((r) => [r.category, r.total_percent, r.mandatory_percent, r.regular_percent]);
    expect(percents(unwrap(services.reports.monthlySummary(range)).rows)).toEqual(
      percents(unwrap(services.reports.summary(range)).rows),
    );
  });

  it('of a range without expenses returns zero amounts and the months of the range', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 1);
    const report = monthly(services, '2030-01-01', '2030-12-31');
    expect(report.period).toEqual({ from: '2030-01-01', to: '2030-12-31', months: 12 });
    expect(report.rows).toEqual([]);
    expect(report.totals.total).toBe(0);
    expect(report.totals.count).toBe(0);
  });

  it('averages count over whole months and computes *_of_category against row total', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-01-10', 900, { mandatory: true, regular: true });
    spend(services, food, '2026-02-10', 1800, { mandatory: false, regular: false });
    spend(services, food, '2026-03-10', 500, { original_currency: 'CZK' });
    spend(services, food, '2026-10-05', 5000, { mandatory: true, regular: true });
    const report = monthly(services, '2026-01-01', '2026-10-14');
    expect(report.rows[0]).toMatchObject({
      category: 'Food',
      count: 2 / 9,
      total: 300,
      mandatory: 100,
      non_mandatory: 200,
      mandatory_of_category: (100 / 300) * 100,
      non_mandatory_of_category: (200 / 300) * 100,
      regular_of_category: (100 / 300) * 100,
      non_regular_of_category: (200 / 300) * 100,
      mandatory_regular: 100,
      non_mandatory_non_regular: 200,
    });
    expect(report.totals.count).toBeCloseTo(2 / 9);
  });
});
