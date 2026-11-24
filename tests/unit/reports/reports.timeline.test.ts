import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend, unwrap } from './helpers';
import { UNKNOWN_CATEGORY_ID } from '@services';

describe('ExpenseReportService.monthlyTimeline', () => {
  it('always returns 12 monthly points with partial and future flags', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    spend(services, food, '2026-02-10', 600, { mandatory: true, regular: true });
    spend(services, food, '2026-05-15', 300, { mandatory: false, regular: true });
    spend(services, food, '2026-10-05', 500, { mandatory: false, regular: false });
    const report = unwrap(services.reports.monthlyTimeline({ currency: 'UAH', from: '2026-01-01', to: '2026-10-14' }));

    expect(report.period).toEqual({ from: '2026-01-01', to: '2026-10-14' });
    expect(report.whole_months).toEqual({ from: '2026-01-01', to: '2026-09-30', months: 9 });
    expect(report.average).toBe(100);
    expect(report.peak_month).toBe(2);
    expect(report.points).toHaveLength(12);

    expect(report.points[1]).toEqual({
      month: 2,
      total: 600,
      mandatory: 600,
      non_mandatory: 0,
      regular: 600,
      non_regular: 0,
      subscription: 0,
      non_subscription: 600,
      count: 1,
      partial: false,
      future: false,
    });
    expect(report.points[9]).toEqual({
      month: 10,
      total: 500,
      mandatory: 0,
      non_mandatory: 500,
      regular: 0,
      non_regular: 500,
      subscription: 0,
      non_subscription: 500,
      count: 1,
      partial: true,
      future: false,
    });
    expect(report.points[10]).toMatchObject({ month: 11, total: 0, count: 0, partial: false, future: true });
    expect(report.points[11]).toMatchObject({ month: 12, total: 0, count: 0, partial: false, future: true });
  });

  it('marks the ending month not partial when period.to is the last day of the month', () => {
    const services = newReportServices();
    const report = unwrap(services.reports.monthlyTimeline({ currency: 'UAH', from: '2026-01-01', to: '2026-02-28' }));
    expect(report.points[1]).toMatchObject({ month: 2, partial: false, future: false });
    expect(report.points[2]).toMatchObject({ month: 3, partial: false, future: true });
  });

  it('returns peak_month null and empty by_category when there is no spending', () => {
    const services = newReportServices();
    spend(services, UNKNOWN_CATEGORY_ID, '2025-03-10', 0);
    const report = unwrap(services.reports.monthlyTimeline({ currency: 'UAH', from: '2025-01-01', to: '2025-12-31' }));
    expect(report.average).toBe(0);
    expect(report.peak_month).toBeNull();
    expect(report.by_category).toEqual([]);
  });

  it('returns 12-element per-category series sorted by total descending and excludes unconverted expenses', () => {
    const services = newReportServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    spend(services, food, '2025-01-10', 100);
    spend(services, food, '2025-03-10', 200);
    spend(services, food, '2025-03-15', 50, { original_currency: 'CZK' });
    spend(services, rent, '2025-06-01', 1000);
    spend(services, UNKNOWN_CATEGORY_ID, '2025-04-01', 0);

    const report = unwrap(services.reports.monthlyTimeline({ currency: 'UAH', from: '2025-01-01', to: '2025-12-31' }));
    expect(report.by_category).toEqual([
      { category_id: rent, months: [0, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0, 0] },
      { category_id: food, months: [100, 0, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    ]);
  });
});
