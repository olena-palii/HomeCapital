import { describe, it, expect } from 'vitest';
import { newCashFlowServices, unwrap, YEAR } from './helpers';

describe('CashFlowReportService.monthlyTimeline', () => {
  it('always has 12 months, each with every figure and its savings rate, a month without records as zeros, and the totals of the period', () => {
    const { reports, income, tax, expense, buy, commission, black } = newCashFlowServices();
    income(4000, { date: '2025-01-31' });
    tax(1000, { date: '2025-01-10' });
    commission(100, { date: '2025-01-11', account_id: black.id });
    expense(900, { date: '2025-01-15' });
    buy(1000, { date: '2025-01-20' });
    expense(300, { date: '2025-03-05' });
    income(9999, { date: '2026-01-01' });
    const timeline = unwrap(reports.monthlyTimeline(YEAR));
    expect(timeline.points.map((point) => point.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(timeline.points[0]).toEqual({
      month: 1,
      gross_income: 4000,
      incomes: 4000,
      dividends: 0,
      taxes: 1000,
      fees: 100,
      commissions: 100,
      hidden_fees: 0,
      net_income: 2900,
      expenses: 900,
      net_savings: 2000,
      net_invested: 1000,
      liquid_cash: 1000,
      savings_rate: (2000 / 2900) * 100,
      partial: false,
      future: false,
    });
    expect(timeline.points[1]).toMatchObject({ gross_income: 0, net_savings: 0, savings_rate: null });
    expect(timeline.points[2]).toMatchObject({
      expenses: 300,
      net_savings: -300,
      liquid_cash: -300,
      savings_rate: null,
    });
    expect(timeline.totals).toMatchObject({ gross_income: 4000, expenses: 1200, net_savings: 1700, liquid_cash: 700 });
  });

  it('a month the period cuts is partial and a month after it is still to come; the averages of the gross income and of the net savings are of the whole months', () => {
    const { reports, income, expense } = newCashFlowServices();
    income(3000, { date: '2025-01-10' });
    income(3000, { date: '2025-02-10' });
    expense(1000, { date: '2025-02-20' });
    income(3000, { date: '2025-03-10' });
    const timeline = unwrap(reports.monthlyTimeline({ ...YEAR, to: '2025-03-15' }));
    expect(timeline.points.slice(0, 4).map(({ partial, future }) => ({ partial, future }))).toEqual([
      { partial: false, future: false },
      { partial: false, future: false },
      { partial: true, future: false },
      { partial: false, future: true },
    ]);
    expect(timeline).toMatchObject({ gross_income_average: 3000, net_savings_average: 2500 });
    expect(timeline.totals.gross_income).toBe(9000);
  });
});
