import { describe, it, expect } from 'vitest';
import { newCashFlowServices, unwrap, YEAR } from './helpers';

describe('CashFlowReportService.summary', () => {
  it('has the gross income, the taxes, the fees, and the net income: the gross less the taxes and the fees', () => {
    const { reports, income, dividend, tax, commission, black } = newCashFlowServices();
    income(5000);
    income(9999, { date: '2024-12-31' });
    dividend(500);
    tax(800);
    commission(30, { account_id: black.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary).toMatchObject({
      period: { from: '2025-01-01', to: '2025-12-31' },
      gross_income: 5500,
      incomes: 5000,
      dividends: 500,
      taxes: 800,
      fees: 30,
      net_income: 4670,
    });
  });

  it('the net savings are the net income less the expenses, and the liquid cash the net savings less the net invested', () => {
    const { reports, income, tax, expense, buy, sell } = newCashFlowServices();
    income(5000);
    tax(1000);
    const paid = expense(1500);
    expense(-100, { refund_of_id: paid.id, date: '2025-07-01' });
    expense(999, { date: '2026-01-01' });
    buy(1200);
    sell(200, { date: '2025-08-01' });
    expect(unwrap(reports.summary(YEAR))).toMatchObject({
      net_income: 4000,
      expenses: 1400,
      net_savings: 2600,
      net_invested: 1000,
      liquid_cash: 1600,
    });
  });

  it('the fees are the commissions plus the hidden fees, each given too; an External fee is in the gross income and in its figure, so it is subtracted once', () => {
    const { reports, income, tax, commission, transfer, black } = newCashFlowServices();
    const paid = income(1000);
    commission(20, { external: true, income_id: paid.id });
    tax(100, { external: true, withheld: true, income_id: paid.id });
    commission(5, { account_id: black.id });
    transfer(90);
    expect(unwrap(reports.summary(YEAR))).toMatchObject({
      gross_income: 1120,
      taxes: 100,
      commissions: 25,
      hidden_fees: 10,
      fees: 35,
      net_income: 985,
    });
  });

  it('the savings rate and the invested rate are of the net income, and null when it is not above 0', () => {
    const { reports, income, tax, expense, buy } = newCashFlowServices();
    income(5000);
    tax(1000);
    expense(3000);
    buy(500);
    expect(unwrap(reports.summary(YEAR))).toMatchObject({ savings_rate: 25, invested_rate: 12.5 });
    tax(4000, { date: '2025-07-01' });
    expect(unwrap(reports.summary(YEAR))).toMatchObject({ net_income: 0, savings_rate: null, invested_rate: null });
  });

  it('the breakdown has expenses, net invested, taxes, fees, and liquid cash, largest first, adding up to the gross income, each with its percent of it', () => {
    const { reports, income, tax, commission, expense, buy, black } = newCashFlowServices();
    income(10000);
    tax(2000);
    commission(500, { account_id: black.id });
    expense(4000);
    buy(1000);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.breakdown).toEqual([
      { key: 'expenses', amount: 4000, percent: 40 },
      { key: 'liquid_cash', amount: 2500, percent: 25 },
      { key: 'taxes', amount: 2000, percent: 20 },
      { key: 'net_invested', amount: 1000, percent: 10 },
      { key: 'fees', amount: 500, percent: 5 },
    ]);
    expect(summary.breakdown.reduce((sum, part) => sum + part.amount, 0)).toBe(summary.gross_income);
    expect(summary).toMatchObject({
      net_income_percent: 75,
      net_savings_percent: 35,
      liquid_cash_percent: (2500 / 3500) * 100,
    });
  });

  it('more sold than bought gives a net invested below zero, and more invested than saved a liquid cash below zero; a part not above zero has no percent, and no part has one without a gross income above 0', () => {
    const { reports, income, expense, buy, sell } = newCashFlowServices();
    income(1000);
    expense(600);
    sell(300);
    const sold = unwrap(reports.summary(YEAR));
    expect(sold).toMatchObject({ net_invested: -300, liquid_cash: 700 });
    expect(sold.breakdown).toEqual([
      { key: 'liquid_cash', amount: 700, percent: 70 },
      { key: 'expenses', amount: 600, percent: 60 },
      { key: 'taxes', amount: 0, percent: null },
      { key: 'fees', amount: 0, percent: null },
      { key: 'net_invested', amount: -300, percent: null },
    ]);
    buy(1000, { date: '2025-07-01' });
    const invested = unwrap(reports.summary(YEAR));
    expect(invested).toMatchObject({
      net_savings: 400,
      net_invested: 700,
      liquid_cash: -300,
      liquid_cash_percent: -75,
    });
    expect(invested.breakdown.find((part) => part.key === 'liquid_cash')).toEqual({
      key: 'liquid_cash',
      amount: -300,
      percent: null,
    });
    expense(1500, { date: '2025-08-01' });
    const spent = unwrap(reports.summary(YEAR));
    expect(spent.net_savings).toBe(-1100);
    expect(spent.liquid_cash_percent).toBeNull();
    const empty = unwrap(reports.summary({ ...YEAR, from: '2024-01-01', to: '2024-12-31' }));
    expect(empty).toMatchObject({ gross_income: 0, net_income_percent: null, net_savings_percent: null });
    expect(empty.breakdown.every((part) => part.percent === null)).toBe(true);
  });

  it('the monthly average has every figure of the whole months divided by their number', () => {
    const { reports, income, tax, expense, buy, commission, black } = newCashFlowServices();
    income(3000, { date: '2025-01-31' });
    income(3000, { date: '2025-02-28' });
    income(3000, { date: '2025-03-10' });
    tax(600, { date: '2025-02-01' });
    commission(60, { date: '2025-01-05', account_id: black.id });
    expense(1200, { date: '2025-02-10' });
    expense(500, { date: '2025-03-10' });
    buy(900, { date: '2025-01-20' });
    const summary = unwrap(reports.summary({ ...YEAR, to: '2025-03-15' }));
    expect(summary.whole_months).toEqual({ from: '2025-01-01', to: '2025-02-28', months: 2 });
    expect(summary.monthly_average).toEqual({
      gross_income: 3000,
      incomes: 3000,
      dividends: 0,
      taxes: 300,
      fees: 30,
      commissions: 30,
      hidden_fees: 0,
      net_income: 2670,
      expenses: 600,
      net_savings: 2070,
      net_invested: 450,
      liquid_cash: 1620,
      savings_rate: (2070 / 2670) * 100,
    });
    expect(summary.gross_income).toBe(9000);
  });

  it('the net savings and the net invested are compared with the year before, a partial year by its run-rate', () => {
    const { reports, income, expense, buy, sell } = newCashFlowServices();
    income(10000, { date: '2024-03-01' });
    expense(6000, { date: '2024-04-01' });
    buy(2000, { date: '2024-05-01' });
    income(6000, { date: '2025-02-01' });
    expense(2000, { date: '2025-03-01' });
    buy(1500, { date: '2025-04-01' });
    sell(500, { date: '2025-05-01' });
    income(9999, { date: '2025-07-05' });
    const summary = unwrap(reports.summary({ ...YEAR, to: '2025-06-30' }));
    expect(summary.net_savings_yoy).toEqual({ annualized_total: 8000, previous_year_total: 4000, yoy_percent: 100 });
    expect(summary.net_invested_yoy).toEqual({ annualized_total: 2000, previous_year_total: 2000, yoy_percent: 0 });
    const fromMidMonth = unwrap(reports.summary({ ...YEAR, from: '2025-01-15', to: '2025-06-30' }));
    expect(fromMidMonth.net_savings_yoy.previous_year_total).toBe(4000);
    expect(fromMidMonth.net_invested_yoy.previous_year_total).toBe(2000);
    const whole = unwrap(reports.summary({ ...YEAR, from: '2024-01-01', to: '2024-12-31' }));
    expect(whole.net_savings_yoy).toEqual({ annualized_total: null, previous_year_total: null, yoy_percent: null });
  });

  it('unconverted names each record without a rate once: an External tax of an income and a fee of investing are named once', () => {
    const { reports, income, tax, commission, expense, buy, transfer } = newCashFlowServices();
    income(700, { original_currency: 'PLN' });
    const paid = income(1000);
    tax(30, { external: true, withheld: true, income_id: paid.id, original_currency: 'GBP' });
    const bought = buy(100, { original_currency: 'USD' });
    commission(3, { investment: true, investment_id: bought.id, original_currency: 'CHF' });
    expense(50, { original_currency: 'SEK' });
    transfer(9, { sent_amount: 10, sent_currency: 'PLN', received_currency: 'PLN' });
    expect(unwrap(reports.summary(YEAR)).unconverted).toEqual({
      count: 6,
      currencies: ['CHF', 'GBP', 'PLN', 'SEK', 'USD'],
    });
  });
});
