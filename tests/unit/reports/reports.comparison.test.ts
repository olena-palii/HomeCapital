import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';
import type { ExpenseServices } from './helpers';
import { UNKNOWN_CATEGORY_ID } from '@services';

const Y2024 = { from: '2024-01-01', to: '2024-12-31' };
const Y2025 = { from: '2025-01-01', to: '2025-12-31' };
/** The current year as the year list gives it: up to today. */
const Y2026 = { from: '2026-01-01', to: '2026-10-14' };

function compare(services: ExpenseServices, first = Y2024, second = Y2025) {
  return unwrap(services.reports.comparison({ currency: 'UAH', first, second }));
}

describe('ExpenseReportService.comparison', () => {
  it('has no Unknown row when it is 0 on both sides', () => {
    const services = newReportServices();
    spend(services, UNKNOWN_CATEGORY_ID, '2024-01-10', 0);
    spend(services, UNKNOWN_CATEGORY_ID, '2025-01-10', 0);
    expect(compare(services).rows).toEqual([]);
  });

  it('has an Unknown row when it is not 0 on one side', () => {
    const services = newReportServices();
    spend(services, UNKNOWN_CATEGORY_ID, '2024-01-10', 0);
    spend(services, UNKNOWN_CATEGORY_ID, '2025-01-10', 1200);
    expect(compare(services).rows).toEqual([expect.objectContaining({ category: 'Unknown', first: 0, second: 1200 })]);
  });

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

  it('rows carry their category color, and the Total row a null color', () => {
    const services = newReportServices();
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    spend(services, food, '2024-01-10', 1200);
    const report = compare(services);
    expect(report.rows[0].color).toBe('#16a34a');
    expect(report.totals.color).toBeNull();
  });

  it('returns first_monthly, second_monthly, monthly_diff, and monthly_diff_percent over whole months', () => {
    const services = newReportServices();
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

  it('returns a change of 100% for a category with spending only in the second period, plain and monthly', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Rent'), '2025-01-10', 2400);
    expect(compare(services).rows[0]).toMatchObject({
      diff: 2400,
      diff_percent: 100,
      monthly_diff: 200,
      monthly_diff_percent: 100,
    });
  });

  it('returns -100% for a category with spending only in the first period, and 0% for the totals of two empty periods', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Rent'), '2024-01-10', 2400);
    expect(compare(services).rows[0]).toMatchObject({ diff_percent: -100, monthly_diff_percent: -100 });
    const empty = compare(services, { from: '2020-01-01', to: '2020-12-31' }, { from: '2021-01-01', to: '2021-12-31' });
    expect(empty.totals).toMatchObject({ diff: 0, diff_percent: 0, monthly_diff: 0, monthly_diff_percent: 0 });
  });

  it('of the same range twice returns diff 0 everywhere', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2025-01-10', 1200);
    const report = compare(services, Y2025, Y2025);
    for (const row of [...report.rows, report.totals]) {
      expect(row).toMatchObject({ diff: 0, diff_percent: 0, monthly_diff: 0, monthly_diff_percent: 0 });
    }
  });

  it('sorts rows by the absolute difference, largest first, a decrease and an increase alike', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Books'), '2025-01-10', 10);
    spend(services, categoryId(services, 'Rent'), '2024-01-10', 9000);
    spend(services, categoryId(services, 'Food'), '2025-01-10', 500);
    expect(compare(services).rows.map((r) => r.category)).toEqual(['Rent', 'Food', 'Books']);
  });

  it('sorts rows with the same absolute difference by name', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Rent'), '2024-01-10', 100);
    spend(services, categoryId(services, 'Books'), '2025-01-10', 100);
    spend(services, categoryId(services, 'Food'), '2024-01-10', 100);
    expect(compare(services).rows.map((r) => r.category)).toEqual(['Books', 'Food', 'Rent']);
  });

  it('totals row covers all categories', () => {
    const services = newReportServices();
    spend(services, categoryId(services, 'Food'), '2024-01-10', 1200);
    spend(services, categoryId(services, 'Rent'), '2025-01-10', 2400);
    expect(compare(services).totals).toEqual({
      category_id: null,
      category: 'Total',
      color: null,
      first: 1200,
      second: 2400,
      diff: 1200,
      diff_percent: 100,
      first_monthly: 100,
      second_monthly: 200,
      monthly_diff: 100,
      monthly_diff_percent: 100,
      first_share: 100,
      second_share: 100,
      share_shift: 0,
    });
  });

  it("returns each side's requested range and its whole-months period", () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2024-06-10', 1);
    const report = compare(services, { from: '2024-06-01', to: '2024-12-31' }, Y2026);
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

  it('side of a past year whose expenses stop in August covers the whole year, in total and per month', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2024-01-05', 600);
    spend(services, food, '2024-08-10', 600);
    spend(services, food, '2025-03-10', 1200);
    const report = compare(services, Y2024, Y2025);
    expect(report.first).toEqual({
      from: '2024-01-01',
      to: '2024-12-31',
      monthly: { from: '2024-01-01', to: '2024-12-31', months: 12 },
    });
    expect(report.totals).toMatchObject({ first: 1200, first_monthly: 100 });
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

  it('a refund lowers the period of its own date: the comparison, the months, and the years use the signed sums', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-12-20', 200);
    spend(services, food, '2025-01-12', -200);
    spend(services, food, '2025-02-01', 50);

    expect(compare(services).rows).toEqual([
      expect.objectContaining({ category: 'Food', first: 200, second: -150, diff: -350 }),
    ]);
    const monthly = unwrap(services.reports.monthlyTimeline({ currency: 'UAH', ...Y2025 }));
    expect(monthly.points.slice(0, 2).map((point) => point.total)).toEqual([-200, 50]);
    const history = unwrap(services.reports.history({ currency: 'UAH', from: 2024, to: 2025 }));
    expect(history.map((year) => year.total)).toEqual([200, -150]);
  });

  it('gives the mandatory, the regular, and the subscription expenses of each side with their difference', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2024-01-10', 1000, { mandatory: true });
    spend(services, food, '2024-02-10', 300, { regular: true, subscription: true });
    spend(services, food, '2024-03-10', 50);
    spend(services, food, '2025-01-10', 1500, { mandatory: true, regular: true });
    spend(services, food, '2025-02-10', 200, { regular: true, subscription: true });
    expect(compare(services).indicators).toEqual({
      mandatory: { first: 1000, second: 1500, diff: 500, diff_percent: 50 },
      regular: { first: 300, second: 1700, diff: 1400, diff_percent: (1400 / 300) * 100 },
      subscription: { first: 300, second: 200, diff: -100, diff_percent: (-100 / 300) * 100 },
    });
  });

  it('every row has the share of its category in the total of each side and their shift', () => {
    const services = newReportServices();
    const [food, rent] = [categoryId(services, 'Food'), categoryId(services, 'Rent')];
    spend(services, food, '2024-01-10', 600);
    spend(services, rent, '2024-01-10', 400);
    spend(services, food, '2025-01-10', 600);
    spend(services, rent, '2025-01-10', 1400);
    const report = compare(services);
    const shares = (row: {
      category: string;
      first_share: number | null;
      second_share: number | null;
      share_shift: number | null;
    }) => [row.category, row.first_share, row.second_share, row.share_shift];
    expect(report.rows.map(shares)).toEqual([
      ['Rent', 40, 70, 30],
      ['Food', 60, 30, -30],
    ]);
    expect(shares(report.totals)).toEqual(['Total', 100, 100, 0]);
  });

  it('the share shift list has the 9 categories with the largest amounts of both sides together, largest first, and Other with the sum and the number of the rest', () => {
    const services = newReportServices();
    for (let index = 1; index <= 12; index++) {
      const id = categoryId(services, `C${String(index).padStart(2, '0')}`);
      spend(services, id, '2024-01-10', index * 10);
      spend(services, id, '2025-01-10', index === 1 ? 500 : index * 20);
    }
    const list = compare(services).share_shift;
    expect(list.map(({ category, first, second, categories }) => [category, first, second, categories])).toEqual([
      ['C01', 10, 500, 1],
      ['C12', 120, 240, 1],
      ['C11', 110, 220, 1],
      ['C10', 100, 200, 1],
      ['C09', 90, 180, 1],
      ['C08', 80, 160, 1],
      ['C07', 70, 140, 1],
      ['C06', 60, 120, 1],
      ['C05', 50, 100, 1],
      ['Other', 20 + 30 + 40, 40 + 60 + 80, 3],
    ]);
    const firstTotal = 780;
    const secondTotal = 500 + 20 * (78 - 1);
    const other = list[9];
    expect(other).toMatchObject({ category_id: null, color: null });
    expect(other.first_share).toBeCloseTo((90 / firstTotal) * 100, 6);
    expect(other.second_share).toBeCloseTo((180 / secondTotal) * 100, 6);
    expect(other.share_shift).toBeCloseTo((180 / secondTotal - 90 / firstTotal) * 100, 6);
    expect(list[0].share_shift).toBeCloseTo((500 / secondTotal - 10 / firstTotal) * 100, 6);
  });

  it('with 10 categories or fewer the share shift list has every category and no Other', () => {
    const services = newReportServices();
    for (let index = 1; index <= 10; index++) {
      const id = categoryId(services, `C${String(index).padStart(2, '0')}`);
      spend(services, id, '2025-01-10', index * 10);
    }
    const list = compare(services).share_shift;
    expect(list).toHaveLength(10);
    expect(list.every((row) => row.categories === 1 && row.category_id !== null)).toBe(true);
    expect(list[0]).toMatchObject({
      category: 'C10',
      first: 0,
      second: 100,
      first_share: 0,
      share_shift: (100 / 550) * 100,
    });
  });
});
