import { describe, it, expect } from 'vitest';
import { newCashFlowServices, unwrap } from './helpers';

describe('CashFlowReportService.history', () => {
  it('has one point per year of the range, oldest first, with every figure, the savings rate, and the change of the net savings against the year before; a year without records is a point of zeros', () => {
    const { reports, income, tax, expense, buy } = newCashFlowServices();
    income(9999, { date: '2021-12-31' });
    income(10000, { date: '2022-03-01' });
    tax(2000, { date: '2022-04-01' });
    expense(4000, { date: '2022-05-01' });
    buy(1000, { date: '2022-06-01' });
    income(12000, { date: '2024-03-01' });
    expense(6000, { date: '2024-05-01' });
    income(9999, { date: '2025-01-01' });
    const points = unwrap(reports.history({ currency: 'EUR', from: 2022, to: 2024 }));
    expect(points.map((point) => point.year)).toEqual([2022, 2023, 2024]);
    expect(points[0]).toEqual({
      year: 2022,
      gross_income: 10000,
      incomes: 10000,
      dividends: 0,
      taxes: 2000,
      fees: 0,
      commissions: 0,
      hidden_fees: 0,
      net_income: 8000,
      expenses: 4000,
      net_savings: 4000,
      net_invested: 1000,
      liquid_cash: 3000,
      savings_rate: 50,
      net_savings_yoy_percent: null,
      partial: false,
      gross_income_annualized: null,
    });
    expect(points[1]).toMatchObject({
      gross_income: 0,
      net_savings: 0,
      savings_rate: null,
      net_savings_yoy_percent: -100,
    });
    expect(points[2]).toMatchObject({ net_savings: 6000, savings_rate: 50, net_savings_yoy_percent: null });
  });

  it('the current year is partial up to the current period and has the run-rate of its gross income', () => {
    const { reports, income, expense, buy } = newCashFlowServices();
    income(5000, { date: '2024-06-01' });
    income(3000, { date: '2025-01-10' });
    income(3000, { date: '2025-02-10' });
    income(1000, { date: '2025-03-10' });
    expense(500, { date: '2025-03-12' });
    income(9999, { date: '2025-03-20' });
    expense(9999, { date: '2025-03-21' });
    buy(9999, { date: '2025-04-01' });
    const points = unwrap(
      reports.history({
        currency: 'EUR',
        from: 2024,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-15' },
      }),
    );
    expect(points[0]).toMatchObject({ year: 2024, gross_income: 5000, partial: false, gross_income_annualized: null });
    expect(points[1]).toMatchObject({
      year: 2025,
      gross_income: 7000,
      expenses: 500,
      net_invested: 0,
      net_savings: 6500,
      partial: true,
      gross_income_annualized: 36000,
    });
  });
});
