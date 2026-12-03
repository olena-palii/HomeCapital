import { describe, it, expect } from 'vitest';
import { newCashFlowServices, unwrap, YEAR } from '../cash-flow-reports/helpers';

/**
 * One set of records of every kind over two years: incomes and dividends with External charges and linked taxes,
 * refunds, direct taxes paid in the next year, commissions, transfers with hidden fees, expenses with a refund,
 * buys and sells, and a record of each kind without a rate.
 */
function cashFlowData() {
  const setup = newCashFlowServices();
  const { services, income, dividend, tax, commission, expense, transfer, buy, sell, black } = setup;
  unwrap(services.rates.create({ date: '2025-04-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.9 }));
  income(8000, { date: '2024-02-10' });
  expense(3000, { date: '2024-03-10' });
  buy(2000, { date: '2024-04-10' });
  tax(900, { date: '2024-05-10' });
  const paid = income(3000, { date: '2025-01-31' });
  commission(40, { external: true, income_id: paid.id, date: '2025-01-31' });
  tax(500, { withheld: true, income_id: paid.id, date: '2025-01-31' });
  income(-300, { date: '2025-02-15', refund_of_id: paid.id });
  income(2000, { date: '2025-04-10', original_currency: 'USD' });
  income(700, { date: '2025-06-30', original_currency: 'PLN' });
  const paidOut = dividend(250, { date: '2025-05-10' });
  tax(37.5, { withheld: true, dividend_id: paidOut.id, date: '2025-05-10' });
  tax(60, { external: true, withheld: true, income_id: paid.id, date: '2025-02-03', original_currency: 'GBP' });
  tax(300, { date: '2025-04-01', year: 2024 });
  tax(120, { date: '2025-11-30' });
  commission(12, { account_id: black.id, date: '2025-02-14' });
  transfer(97, { sent_date: '2025-03-10', received_date: '2025-03-10' });
  transfer(90, { sent_date: '2025-08-31', received_date: '2025-09-02' });
  const meal = expense(400, { date: '2025-01-15' });
  expense(-50, { refund_of_id: meal.id, date: '2025-02-01' });
  expense(1500, { date: '2025-06-01' });
  expense(80, { date: '2025-07-01', original_currency: 'SEK' });
  const bought = buy(1000, { date: '2025-03-01' });
  commission(5, { investment: true, investment_id: bought.id, date: '2025-03-01' });
  sell(400, { date: '2025-09-15' });
  buy(100, { date: '2025-10-01', original_currency: 'CHF' });
  income(9999, { date: '2026-01-05' });
  tax(200, { date: '2026-02-10', year: 2025 });
  return setup;
}

const PERIODS = [YEAR, { ...YEAR, to: '2025-06-15' }, { ...YEAR, from: '2025-05-01' }, { ...YEAR, from: '2025-03-10' }];

const FIGURES = [
  'gross_income',
  'incomes',
  'dividends',
  'taxes',
  'fees',
  'commissions',
  'hidden_fees',
  'net_income',
  'expenses',
  'net_savings',
  'net_invested',
  'liquid_cash',
  'savings_rate',
] as const;

/** Two values of a figure are equal: both `null`, or close numbers. */
function expectSame(actual: number | null, expected: number | null) {
  if (expected === null) expect(actual).toBeNull();
  else expect(actual).toBeCloseTo(expected);
}

describe('Cash flow in several reports', () => {
  it('totals gives every figure of a period, equal to the summary of that period', () => {
    const { reports } = cashFlowData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const totals = reports.totals({ from: period.from, to: period.to }, period.currency);
      for (const figure of FIGURES) expectSame(totals[figure], summary[figure]);
      expect(totals.unconverted).toEqual(summary.unconverted);
    }
  });

  it('for a year the gross income, the taxes and the fees, the expenses, and the net invested are equal to those of the reports that own them', () => {
    const { reports, services } = cashFlowData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const incomes = unwrap(services.incomeReports.summary(period));
      const taxFees = unwrap(services.taxFeeReports.summary(period));
      const expenses = unwrap(services.expenseReports.summary(period));
      const investments = unwrap(services.investmentReports.summary(period));
      expect(summary.gross_income).toBeCloseTo(incomes.totals.total);
      expect(summary.dividends).toBeCloseTo(incomes.structure.dividends);
      expect(summary.taxes).toBeCloseTo(taxFees.taxes);
      expect(summary.commissions).toBeCloseTo(taxFees.commissions);
      expect(summary.hidden_fees).toBeCloseTo(taxFees.hidden_fees);
      expect(summary.fees).toBeCloseTo(taxFees.fees);
      expect(summary.gross_income).toBeCloseTo(taxFees.gross_income);
      expect(summary.expenses).toBeCloseTo(expenses.totals.total);
      expect(summary.net_invested).toBeCloseTo(investments.net_invested);
    }
  });

  it('every month of the timeline is equal to the same month of the timelines of the four reports, and the months add up to the summary', () => {
    const { reports, services } = cashFlowData();
    for (const period of PERIODS) {
      const timeline = unwrap(reports.monthlyTimeline(period));
      const incomes = unwrap(services.incomeReports.monthlyTimeline(period)).points;
      const taxFees = unwrap(services.taxFeeReports.monthlyTimeline(period)).points;
      const expenses = unwrap(services.expenseReports.monthlyTimeline(period)).points;
      const investments = unwrap(services.investmentReports.monthlyTimeline(period)).points;
      timeline.points.forEach((point, index) => {
        expect(point.gross_income).toBeCloseTo(incomes[index].total);
        expect(point.taxes).toBeCloseTo(taxFees[index].taxes);
        expect(point.commissions).toBeCloseTo(taxFees[index].commissions);
        expect(point.hidden_fees).toBeCloseTo(taxFees[index].hidden_fees);
        expect(point.expenses).toBeCloseTo(expenses[index].total);
        expect(point.net_invested).toBeCloseTo(investments[index].buys - investments[index].sells);
      });
      const summary = unwrap(reports.summary(period));
      for (const figure of FIGURES.filter((key) => key !== 'savings_rate')) {
        expect(timeline.points.reduce((sum, point) => sum + point[figure], 0)).toBeCloseTo(summary[figure]);
        expect(timeline.totals[figure]).toBeCloseTo(summary[figure]);
      }
    }
  });

  it('every year of the history is equal to the summary of that year, the current year to the summary of its period', () => {
    const { reports } = cashFlowData();
    const current = { from: '2025-01-01', to: '2025-06-15' };
    const points = unwrap(reports.history({ currency: 'EUR', from: 2023, to: 2026, current_period: current }));
    const periods = [
      { currency: 'EUR', from: '2023-01-01', to: '2023-12-31' },
      { currency: 'EUR', from: '2024-01-01', to: '2024-12-31' },
      { currency: 'EUR', ...current },
      { currency: 'EUR', from: '2026-01-01', to: '2026-12-31' },
    ];
    points.forEach((point, index) => {
      const summary = unwrap(reports.summary(periods[index]));
      for (const figure of FIGURES) expectSame(point[figure], summary[figure]);
    });
    expect(points[2].partial).toBe(true);
    expect(points[3].gross_income).toBeCloseTo(9999);
  });

  it('the points of the trends are equal to the years of the history', () => {
    const { reports } = cashFlowData();
    const options = { currency: 'EUR', from: 2023, to: 2026, current_period: { from: '2025-01-01', to: '2025-06-15' } };
    const history = unwrap(reports.history(options));
    const trends = unwrap(reports.trends(options));
    for (const row of trends.rows) {
      expect(row.points).toHaveLength(history.length);
      row.points.forEach((point, index) => {
        expect(point.year).toBe(history[index].year);
        expect(point.partial).toBe(history[index].partial);
        expect(point.amount).toBeCloseTo(history[index][row.key]);
      });
    }
  });
});
