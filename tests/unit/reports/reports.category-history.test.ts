import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';

const Y2025_2026 = { from: 2025, to: 2026 };

describe('ExpenseReportService.categoryHistory', () => {
  it('lists categories with spending in any year, sorted by name', () => {
    const services = newReportServices();
    const rent = categoryId(services, 'Rent');
    const food = categoryId(services, 'Food');
    const travel = categoryId(services, 'Travel');
    categoryId(services, 'Books');
    spend(services, rent, '2025-03-10', 10);
    spend(services, food, '2026-03-10', 10);
    spend(services, travel, '2026-03-10', 10, { original_currency: 'CZK' });
    expect(unwrap(services.reports.categoryHistory({ currency: 'UAH', ...Y2025_2026 })).categories).toEqual([
      { category_id: food, category: 'Food' },
      { category_id: rent, category: 'Rent' },
    ]);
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
});
