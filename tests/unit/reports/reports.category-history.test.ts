import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';
import { UNKNOWN_CATEGORY_ID } from '@services';

const Y2025_2026 = { from: 2025, to: 2026 };

describe('ExpenseReportService.categoryHistory', () => {
  it('lists categories with spending in any year, sorted by name, with color, total, and growth_percent', () => {
    const services = newReportServices();
    const rent = unwrap(services.categories.create({ name: 'Rent', color: '#dc2626' })).id;
    const food = unwrap(services.categories.create({ name: 'Food', color: '#16a34a' })).id;
    const travel = categoryId(services, 'Travel');
    categoryId(services, 'Books');
    spend(services, rent, '2025-03-10', 100);
    spend(services, rent, '2026-03-10', 150);
    spend(services, food, '2026-03-10', 10);
    spend(services, travel, '2026-03-10', 10, { original_currency: 'CZK' });
    expect(unwrap(services.reports.categoryHistory({ currency: 'UAH', ...Y2025_2026 })).categories).toEqual([
      { category_id: food, category: 'Food', color: '#16a34a', total: 10, growth_percent: null },
      { category_id: rent, category: 'Rent', color: '#dc2626', total: 250, growth_percent: 50 },
    ]);
  });

  it('leaves out Unknown when it is 0 in every year of the range', () => {
    const services = newReportServices();
    spend(services, UNKNOWN_CATEGORY_ID, '2025-03-10', 0);
    spend(services, UNKNOWN_CATEGORY_ID, '2026-03-10', 0);
    const report = unwrap(services.reports.categoryHistory({ currency: 'UAH', ...Y2025_2026 }));
    expect(report.categories).toEqual([]);
    expect(report.points).toEqual([{ year: 2025 }, { year: 2026 }]);
  });

  it('lists Unknown when it is not 0 in one year of the range', () => {
    const services = newReportServices();
    spend(services, UNKNOWN_CATEGORY_ID, '2025-03-10', 0);
    spend(services, UNKNOWN_CATEGORY_ID, '2026-03-10', 7);
    const report = unwrap(services.reports.categoryHistory({ currency: 'UAH', ...Y2025_2026 }));
    expect(report.categories).toEqual([
      { category_id: UNKNOWN_CATEGORY_ID, category: 'Unknown', color: '#d1d5db', total: 7, growth_percent: null },
    ]);
    expect(report.points).toEqual([
      { year: 2025, [UNKNOWN_CATEGORY_ID]: 0 },
      { year: 2026, [UNKNOWN_CATEGORY_ID]: 7 },
    ]);
  });

  it('excludes partial current year from growth_percent when earlier completed years exist', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2024-03-10', 100);
    spend(services, food, '2025-03-10', 150);
    spend(services, food, '2026-03-10', 20);
    spend(services, rent, '2025-03-10', 200);
    spend(services, rent, '2026-03-10', 100);
    const report = unwrap(
      services.reports.categoryHistory({
        currency: 'UAH',
        from: 2024,
        to: 2026,
        current_period: { from: '2026-01-01', to: '2026-10-14' },
      }),
    );
    expect(report.categories.find((c) => c.category === 'Food')).toMatchObject({
      total: 270,
      growth_percent: 50,
    });
    expect(report.categories.find((c) => c.category === 'Rent')).toMatchObject({
      total: 300,
      growth_percent: null,
    });
  });

  it('returns per year the amount of every listed category under its id', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2025-03-10', 10);
    spend(services, food, '2025-04-10', 5);
    spend(services, rent, '2025-03-10', 100);
    spend(services, food, '2026-03-10', 20);
    spend(services, rent, '2026-03-10', 200);
    const { points } = unwrap(services.reports.categoryHistory({ currency: 'UAH', ...Y2025_2026 }));
    expect(points).toEqual([
      expect.objectContaining({ year: 2025, [food]: 15, [rent]: 100 }),
      expect.objectContaining({ year: 2026, [food]: 20, [rent]: 200 }),
    ]);
  });

  it('returns 0 for a category without spending in a year', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2025-03-10', 10);
    spend(services, rent, '2026-03-10', 200);
    const { points } = unwrap(services.reports.categoryHistory({ currency: 'UAH', ...Y2025_2026 }));
    expect(points).toEqual([
      expect.objectContaining({ year: 2025, [food]: 10, [rent]: 0 }),
      expect.objectContaining({ year: 2026, [food]: 0, [rent]: 200 }),
    ]);
  });

  it('returns one point per year of the range, with 0 for every category without spending in it', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2023-03-10', 10);
    spend(services, rent, '2025-03-10', 200);
    const range = { currency: 'UAH', from: 2023, to: 2025 };
    expect(unwrap(services.reports.categoryHistory(range)).points).toEqual([
      { year: 2023, [food]: 10, [rent]: 0 },
      { year: 2024, [food]: 0, [rent]: 0 },
      { year: 2025, [food]: 0, [rent]: 200 },
    ]);
  });

  it('compares selected_year against the previous year for growth_percent when selected_year is given', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    const travel = categoryId(services, 'Travel');
    spend(services, food, '2024-03-10', 100);
    spend(services, food, '2025-03-10', 125);
    spend(services, rent, '2025-03-10', 500);
    spend(services, travel, '2024-03-10', 200);
    // 2026 has no spending yet; selecting 2025 compares 2025 vs 2024 instead of returning -100%
    const report2025 = unwrap(
      services.reports.categoryHistory({ currency: 'UAH', from: 2024, to: 2026, selected_year: 2025 }),
    );
    const byName = Object.fromEntries(report2025.categories.map((c) => [c.category, c.growth_percent]));
    expect(byName).toEqual({
      Food: 25,
      Rent: 100,
      Travel: -100,
    });

    // Selecting the first year in range has no previous year -> null growth_percent
    const report2024 = unwrap(
      services.reports.categoryHistory({ currency: 'UAH', from: 2024, to: 2026, selected_year: 2024 }),
    );
    expect(report2024.categories.every((c) => c.growth_percent === null)).toBe(true);
  });
});
