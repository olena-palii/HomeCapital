import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService expected tax and net income', () => {
  it('a category with a rate above 0 expects its gross times the rate, whatever was withheld, and shows the rate', () => {
    const { reports, category, income, tax, commission } = newIncomeReportServices();
    const salary = category('Salary', { 2024: 20, 2025: 25 });
    const paid = income(salary.id, 900);
    commission(100, { external: true, income_id: paid.id });
    tax(400, { withheld: true, income_id: paid.id });
    const row = unwrap(reports.summary(YEAR)).rows[0];
    expect(row).toMatchObject({ category: 'Salary', total: 1000, tax_rate: 25, expected_tax: 250 });
  });

  it('a category without a rate, or with a rate of 0, expects the taxes linked to its incomes, External or on an account, returns with their sign, and shows no rate', () => {
    const { reports, category, income, tax, account } = newIncomeReportServices();
    const gifts = category('Gifts');
    const prizes = category('Prizes', { 2025: 0 });
    const given = income(gifts.id, 1000);
    tax(100, { withheld: true, account_id: account.id, income_id: given.id });
    tax(-30, { withheld: true, income_id: given.id });
    const won = income(prizes.id, 450);
    tax(50, { external: true, withheld: true, income_id: won.id });
    const rows = unwrap(reports.summary(YEAR)).rows;
    expect(rows.map((row) => [row.category, row.total, row.tax_rate, row.expected_tax])).toEqual([
      ['Gifts', 1000, null, 70],
      ['Prizes', 500, null, 50],
    ]);
  });

  it('the dividends expect the taxes linked to them', () => {
    const { reports, dividend, tax } = newIncomeReportServices();
    const paid = dividend(100);
    tax(15, { withheld: true, dividend_id: paid.id });
    tax(10, { external: true, withheld: true, dividend_id: dividend(50).id });
    expect(unwrap(reports.summary(YEAR)).rows[0]).toMatchObject({
      category: 'Dividends',
      total: 160,
      tax_rate: null,
      expected_tax: 25,
    });
  });

  it('a commission, a direct tax, and a tax linked to another record are no expected tax', () => {
    const { services, reports, category, income, tax, commission, account, broker } = newIncomeReportServices();
    const gifts = category('Gifts');
    const given = income(gifts.id, 1000);
    commission(40, { account_id: account.id, income_id: given.id });
    tax(100);
    const investment = unwrap(
      services.investments.create({
        date: '2025-06-10',
        original_currency: 'EUR',
        broker_id: broker.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
      }),
    );
    tax(10, { withheld: true, investment_id: investment.id });
    tax(10, { withheld: true });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows[0]).toMatchObject({ total: 1000, expected_tax: 0 });
    expect(summary.totals.expected_tax).toBe(0);
  });

  it('net income is the gross less the expected tax, in every row and in the total, with the percent of the expected tax of the total', () => {
    const { reports, category, income, dividend, tax } = newIncomeReportServices();
    income(category('Salary', { 2025: 20 }).id, 1000);
    tax(30, { withheld: true, dividend_id: dividend(200).id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows.map((row) => [row.category, row.total, row.expected_tax, row.net_income])).toEqual([
      ['Salary', 1000, 200, 800],
      ['Dividends', 200, 30, 170],
    ]);
    expect(summary.totals).toMatchObject({
      total: 1200,
      expected_tax: 230,
      net_income: 970,
      expected_tax_percent: (230 / 1200) * 100,
    });
  });

  it('the percent of the expected tax is null when the total is not above zero', () => {
    const { reports } = newIncomeReportServices();
    expect(unwrap(reports.summary(YEAR)).totals.expected_tax_percent).toBeNull();
  });

  it('a linked tax without a rate counts as 0 and is named in unconverted once, also when it is External', () => {
    const { reports, category, income, tax } = newIncomeReportServices();
    const gifts = category('Gifts');
    const given = income(gifts.id, 1000);
    tax(100, { withheld: true, income_id: given.id, original_currency: 'PLN' });
    tax(30, { external: true, withheld: true, income_id: given.id, original_currency: 'GBP' });
    tax(20, { withheld: true, income_id: given.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows[0]).toMatchObject({ total: 1000, expected_tax: 20 });
    expect(summary.unconverted).toEqual({ count: 2, currencies: ['GBP', 'PLN'] });
  });
});

describe('IncomeReportService rows and totals', () => {
  it('a row whose records lack a rate but have an expected tax stays, so the totals are the sum of the rows', () => {
    const { reports, category, income, tax } = newIncomeReportServices();
    const salary = category('Salary');
    const gifts = category('Gifts');
    income(salary.id, 1000);
    const given = income(gifts.id, 400, { original_currency: 'PLN' });
    tax(50, { withheld: true, income_id: given.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows.map((row) => [row.category, row.total, row.expected_tax, row.net_income, row.count])).toEqual([
      ['Salary', 1000, 0, 1000, 1],
      ['Gifts', 0, 50, -50, 0],
    ]);
    expect(summary.totals).toMatchObject({ total: 1000, expected_tax: 50, net_income: 950, count: 1 });
  });
});
