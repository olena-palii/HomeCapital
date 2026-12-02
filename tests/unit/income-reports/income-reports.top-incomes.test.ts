import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService.topIncomes', () => {
  it('are the records with the largest gross, then the latest, then by id, 5 by default, each with its original amount and currency and the ticker of a dividend', () => {
    const { reports, category, income, dividend, commission, rate } = newIncomeReportServices();
    const salary = category('Salary');
    rate('2025-06-10', 'EUR', 'USD', 2);
    const paid = income(salary.id, 1000, { original_currency: 'USD', description: 'June', passive: true });
    commission(100, { external: true, income_id: paid.id });
    const first = income(salary.id, 500, { date: '2025-03-01' });
    const second = income(salary.id, 500, { date: '2025-03-01' });
    const later = income(salary.id, 500, { date: '2025-04-01' });
    const paidOut = dividend(550, { stock: 'MSFT' });
    income(salary.id, 100);
    income(salary.id, 9000, { original_currency: 'PLN' });
    const top = unwrap(reports.topIncomes(YEAR));
    expect(top.map((row) => row.id)).toEqual([paid.id, paidOut.id, later.id, second.id, first.id]);
    expect(top[0]).toEqual({
      source: 'incomes',
      category_id: salary.id,
      id: paid.id,
      date: '2025-06-10',
      description: 'June',
      category: 'Salary',
      color: salary.color,
      stock: null,
      passive: true,
      original_amount: 1000,
      original_currency: 'USD',
      amount: 600,
    });
    expect(top[1]).toMatchObject({
      source: 'dividends',
      category_id: null,
      category: 'Dividends',
      color: null,
      stock: 'MSFT',
      passive: true,
      amount: 550,
    });
    expect(unwrap(reports.topIncomes({ ...YEAR, limit: 2 }))).toHaveLength(2);
  });

  it('of one category, of the dividends, and of the passive records only', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    const interest = category('Interest');
    const paid = income(salary.id, 1000);
    const earned = income(interest.id, 300, { passive: true });
    const active = income(interest.id, 200);
    const paidOut = dividend(100);
    const ids = (options: Record<string, unknown>) =>
      unwrap(reports.topIncomes({ ...YEAR, ...options })).map((row) => row.id);
    expect(ids({ category_id: interest.id })).toEqual([earned.id, active.id]);
    expect(ids({ source: 'dividends' })).toEqual([paidOut.id]);
    expect(ids({ source: 'incomes' })).toEqual([paid.id, earned.id, active.id]);
    expect(ids({ passive: true })).toEqual([earned.id, paidOut.id]);
    expect(ids({ passive: false })).toEqual([paid.id, active.id]);
  });

  it.each([0, 51, 2.5])('rejects a limit of %s under its field', (limit) => {
    const { reports } = newIncomeReportServices();
    expect(reports.topIncomes({ ...YEAR, limit })).toEqual({
      ok: false,
      issues: [{ field: 'limit', message: `Invalid limit: ${limit}. Expected format: a whole number from 1 to 50` }],
    });
  });

  it('accepts a limit of 1 and of 50', () => {
    const { reports } = newIncomeReportServices();
    expect(reports.topIncomes({ ...YEAR, limit: 1 }).ok).toBe(true);
    expect(reports.topIncomes({ ...YEAR, limit: 50 }).ok).toBe(true);
  });
});
