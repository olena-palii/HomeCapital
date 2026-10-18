import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';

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
    expect(unwrap(services.reports.categoryHistory({ currency: 'UAH' })).categories).toEqual([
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
    const { points } = unwrap(services.reports.categoryHistory({ currency: 'UAH' }));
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
    const { points } = unwrap(services.reports.categoryHistory({ currency: 'UAH' }));
    expect(points).toEqual([
      expect.objectContaining({ year: 2025, [food]: 10, [rent]: 0 }),
      expect.objectContaining({ year: 2026, [food]: 0, [rent]: 200 }),
    ]);
  });

  it('returns from and to per year like history', () => {
    const services = newReportServices();
    const food = categoryId(services);
    spend(services, food, '2024-06-10', 1);
    spend(services, food, '2026-03-10', 1);
    const history = unwrap(services.reports.history({ currency: 'UAH' })).map((p) => [p.year, p.from, p.to]);
    const points = unwrap(services.reports.categoryHistory({ currency: 'UAH' })).points.map((p) => [
      p.year,
      p.from,
      p.to,
    ]);
    expect(points).toEqual(history);
  });
});
