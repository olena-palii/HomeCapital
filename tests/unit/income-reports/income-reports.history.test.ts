import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap } from './helpers';

const RANGE = { currency: 'EUR', from: 2022, to: 2025 };

describe('IncomeReportService.history', () => {
  it('has one point per year of the range, oldest first, with the change against the year before; a year without incomes is a point of zeros', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 1000, { date: '2022-03-10' });
    income(salary.id, 1200, { date: '2024-03-10', passive: true });
    dividend(300, { date: '2024-05-10' });
    income(salary.id, 750, { date: '2025-03-10' });
    income(salary.id, 9999, { date: '2021-03-10' });
    const points = unwrap(reports.history(RANGE));
    expect(points).toEqual([
      {
        year: 2022,
        total: 1000,
        active: 1000,
        passive: 0,
        expected_tax: 0,
        net_income: 1000,
        count: 1,
        yoy_percent: null,
        partial: false,
        annualized: null,
      },
      {
        year: 2023,
        total: 0,
        active: 0,
        passive: 0,
        expected_tax: 0,
        net_income: 0,
        count: 0,
        yoy_percent: -100,
        partial: false,
        annualized: null,
      },
      {
        year: 2024,
        total: 1500,
        active: 0,
        passive: 1500,
        expected_tax: 0,
        net_income: 1500,
        count: 2,
        yoy_percent: null,
        partial: false,
        annualized: null,
      },
      {
        year: 2025,
        total: 750,
        active: 750,
        passive: 0,
        expected_tax: 0,
        net_income: 750,
        count: 1,
        yoy_percent: -50,
        partial: false,
        annualized: null,
      },
    ]);
  });

  it('the expected tax of a year uses the rates of that year', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary', { 2023: 10, 2025: 20 });
    income(salary.id, 1000, { date: '2023-03-10' });
    income(salary.id, 1000, { date: '2024-03-10' });
    income(salary.id, 1000, { date: '2025-03-10' });
    const points = unwrap(reports.history({ ...RANGE, from: 2023 }));
    expect(points.map((point) => [point.year, point.expected_tax, point.net_income])).toEqual([
      [2023, 100, 900],
      [2024, 100, 900],
      [2025, 200, 800],
    ]);
  });

  it('the current year is partial up to the current period and has its run-rate', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 1200, { date: '2024-03-10' });
    income(salary.id, 300, { date: '2025-01-10' });
    income(salary.id, 600, { date: '2025-02-10' });
    income(salary.id, 5000, { date: '2025-03-10' });
    const points = unwrap(
      reports.history({ ...RANGE, from: 2024, current_period: { from: '2025-01-01', to: '2025-03-15' } }),
    );
    expect(points.map((point) => [point.year, point.total, point.partial, point.annualized])).toEqual([
      [2024, 1200, false, null],
      [2025, 5900, true, 5400],
    ]);
  });

  it('a current period that starts in the year before has the run-rate of all its whole months', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 300, { date: '2024-10-10' });
    income(salary.id, 100, { date: '2025-01-10' });
    income(salary.id, 200, { date: '2025-02-10' });
    const current_period = { from: '2024-10-01', to: '2025-03-05' };
    for (const from of [2024, 2025])
      expect(
        unwrap(reports.history({ ...RANGE, from, current_period })).find((point) => point.year === 2025),
      ).toMatchObject({
        year: 2025,
        partial: true,
        annualized: 1440,
      });
  });

  it('a current period without a whole month has the run-rate of its own days', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 100, { date: '2025-01-03' });
    income(salary.id, 200, { date: '2025-01-17' });
    income(salary.id, 400, { date: '2025-01-25' });
    const annualized = (from: string, to: string) =>
      unwrap(reports.history({ ...RANGE, from: 2025, current_period: { from, to } }))[0].annualized;
    expect(annualized('2025-01-01', '2025-01-15')).toBe(1200);
    expect(annualized('2025-01-15', '2025-01-20')).toBe(2400);
  });

  it('a year has the totals of the summary of that year, with the External charges and the linked taxes of its records', () => {
    const { reports, category, income, dividend, tax, commission, account } = newIncomeReportServices();
    const salary = category('Salary', { 2025: 20 });
    const gifts = category('Gifts');
    const paid = income(salary.id, 900, { date: '2025-02-10', passive: true });
    commission(100, { external: true, income_id: paid.id });
    commission(30, { account_id: account.id, income_id: paid.id });
    income(salary.id, -100, { date: '2025-03-10', refund_of_id: paid.id, passive: true });
    const given = income(gifts.id, 500, { date: '2025-04-10' });
    tax(40, { withheld: true, income_id: given.id });
    tax(10, { external: true, withheld: true, income_id: given.id });
    income(gifts.id, 700, { original_currency: 'PLN' });
    const paidOut = dividend(200, { date: '2025-11-30' });
    tax(30, { withheld: true, dividend_id: paidOut.id });
    const point = unwrap(reports.history({ ...RANGE, from: 2025 }))[0];
    const { totals } = unwrap(reports.summary({ currency: 'EUR', from: '2025-01-01', to: '2025-12-31' }));
    expect(point).toMatchObject({
      total: totals.total,
      active: totals.active,
      passive: totals.passive,
      expected_tax: totals.expected_tax,
      net_income: totals.net_income,
      count: totals.count,
    });
    expect(point).toMatchObject({ total: 1610, active: 510, passive: 1100, expected_tax: 260, count: 4 });
  });
});
