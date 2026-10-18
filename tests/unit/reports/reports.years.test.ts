import { describe, it, expect } from 'vitest';
import { newReportServices, categoryId, spend } from './helpers';

describe('ExpenseReportService.years', () => {
  it('returns [] when there are no expenses', () => {
    expect(newReportServices().reports.years()).toEqual([]);
  });

  it('returns distinct years of expenses, newest first, with gaps kept', () => {
    const services = newReportServices();
    const food = categoryId(services);
    for (const date of ['2019-05-01', '2024-01-01', '2024-07-01', '2026-02-01', '2025-12-31'])
      spend(services, food, date, 1);
    expect(services.reports.years()).toEqual([2026, 2025, 2024, 2019]);
  });

  it('counts expenses without a converted amount', () => {
    const services = newReportServices();
    spend(services, categoryId(services), '2023-05-01', 1, { original_currency: 'CZK' });
    expect(services.reports.years()).toEqual([2023]);
  });
});
