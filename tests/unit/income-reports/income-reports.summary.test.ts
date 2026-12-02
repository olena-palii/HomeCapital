import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService.summary', () => {
  it('has one row per income category with its gross and count, and the total', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    const rent = category('Rent');
    income(salary.id, 1000);
    income(salary.id, 500, { date: '2025-07-10' });
    income(rent.id, 300);
    const summary = unwrap(reports.summary(YEAR));
    expect(
      summary.rows.map((row) => [row.source, row.category_id, row.category, row.color, row.total, row.count]),
    ).toEqual([
      ['incomes', salary.id, 'Salary', salary.color, 1500, 2],
      ['incomes', rent.id, 'Rent', rent.color, 300, 1],
    ]);
    expect(summary.totals).toMatchObject({ total: 1800, count: 3 });
    expect(summary.period).toEqual({ from: YEAR.from, to: YEAR.to });
  });

  it('the gross of an income is its amount plus the External charges linked to it; a fee on an account adds nothing', () => {
    const { reports, category, income, commission, tax, account } = newIncomeReportServices();
    const salary = category('Salary');
    const paid = income(salary.id, 800);
    commission(50, { external: true, income_id: paid.id });
    tax(150, { external: true, withheld: true, income_id: paid.id });
    commission(20, { account_id: account.id, income_id: paid.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows[0]).toMatchObject({ category: 'Salary', total: 1000, count: 1 });
    expect(summary.totals.total).toBe(1000);
  });

  it('all dividends are one row named Dividends, without a category and a color', () => {
    const { reports, category, income, dividend, commission } = newIncomeReportServices();
    income(category('Salary').id, 100);
    const paid = dividend(200);
    commission(10, { external: true, dividend_id: paid.id });
    dividend(90, { stock: 'MSFT', date: '2025-09-01' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows[0]).toEqual(
      expect.objectContaining({
        source: 'dividends',
        category_id: null,
        category: 'Dividends',
        color: null,
        total: 300,
        count: 2,
      }),
    );
    expect(summary.totals).toMatchObject({ total: 400, count: 3 });
  });

  it('rows come by gross, largest first, then by name; a category with nothing in the period is left out; a record outside the period is not counted', () => {
    const { reports, category, income } = newIncomeReportServices();
    const rent = category('Rent');
    const bonus = category('Bonus');
    const salary = category('Salary');
    category('Gifts');
    income(rent.id, 500);
    income(bonus.id, 500);
    income(salary.id, 900);
    income(salary.id, 5000, { date: '2024-12-31' });
    income(salary.id, 5000, { date: '2026-01-01' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows.map((row) => [row.category, row.total])).toEqual([
      ['Salary', 900],
      ['Bonus', 500],
      ['Rent', 500],
    ]);
    expect(summary.totals.total).toBe(1900);
  });

  it('a refund lowers the gross of its row, and a row not above zero takes no share', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    const bonus = category('Bonus');
    const paid = income(salary.id, 1000);
    income(salary.id, -200, { refund_of_id: paid.id });
    const given = income(bonus.id, 300, { date: '2024-06-10' });
    income(bonus.id, -300, { refund_of_id: given.id });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows.map((row) => [row.category, row.total, row.total_percent])).toEqual([
      ['Salary', 800, 100],
      ['Bonus', -300, null],
    ]);
    expect(summary.totals.total).toBe(500);
  });

  it('up to 10 rows above zero are slices one by one', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    income(category('Salary').id, 300);
    dividend(100);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.slices.map((slice) => [slice.source, slice.category, slice.total, slice.total_percent])).toEqual([
      ['incomes', 'Salary', 300, 75],
      ['dividends', 'Dividends', 100, 25],
    ]);
    expect(summary.other_categories).toEqual([]);
  });

  it('more than 10 rows fold into the largest 9 slices and Other, with the folded rows listed', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    for (let i = 1; i <= 10; i++) income(category(`C${String(i).padStart(2, '0')}`).id, 1100 - i * 100);
    dividend(50);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.slices.map((slice) => slice.category)).toEqual([
      ...Array.from({ length: 9 }, (_, i) => `C${String(i + 1).padStart(2, '0')}`),
      'Other',
    ]);
    expect(summary.slices[9]).toEqual({
      source: null,
      category_id: null,
      category: 'Other',
      color: null,
      total: 150,
      total_percent: (150 / 5550) * 100,
    });
    expect(summary.other_categories.map((slice) => [slice.source, slice.category, slice.total])).toEqual([
      ['incomes', 'C10', 100],
      ['dividends', 'Dividends', 50],
    ]);
  });

  it('a record without a rate counts as 0, is left out of the count, and is named in unconverted; the rate matches are counted', () => {
    const { reports, category, income, dividend, rate } = newIncomeReportServices();
    const salary = category('Salary');
    rate('2025-06-10', 'EUR', 'USD', 1.25);
    rate('2025-06-01', 'EUR', 'CZK', 25);
    income(salary.id, 100);
    income(salary.id, 125, { original_currency: 'USD' });
    income(salary.id, 250, { original_currency: 'CZK' });
    income(salary.id, 1000, { original_currency: 'PLN' });
    dividend(1000, { original_currency: 'GBP' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows.map((row) => [row.category, row.total, row.count])).toEqual([['Salary', 210, 3]]);
    expect(summary.totals).toMatchObject({ total: 210, count: 3 });
    expect(summary.unconverted).toEqual({ count: 2, currencies: ['GBP', 'PLN'] });
    expect(summary.rate_matches).toEqual({ exact: 2, nearest: 1, cross: 0, missing: 2, exact_percent: 40 });
  });

  it('a partial year is compared with the year before by its run-rate, and has its average per whole month', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 500, { date: '2025-01-10' });
    dividend(500, { date: '2025-03-10' });
    income(salary.id, 300, { date: '2025-06-10' });
    income(salary.id, 1200, { date: '2024-05-10' });
    const summary = unwrap(reports.summary({ ...YEAR, to: '2025-06-15' }));
    expect(summary).toMatchObject({
      is_partial: true,
      whole_months: { from: '2025-01-01', to: '2025-05-31', months: 5 },
      monthly_average: 200,
      annualized_total: 2400,
      previous_year_total: 1200,
      yoy_percent: 100,
    });
    expect(summary.totals.total).toBe(1300);
  });

  it('a whole year is compared with the year before by its total', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 1800);
    income(salary.id, 1200, { date: '2024-05-10' });
    expect(unwrap(reports.summary(YEAR))).toMatchObject({
      is_partial: false,
      monthly_average: 150,
      annualized_total: null,
      previous_year_total: 1200,
      yoy_percent: 50,
    });
  });
});

describe('IncomeReportService Unknown category', () => {
  it('the Unknown category is a row only where its amount is not 0', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 1000);
    const lost = income(0, 300, { date: '2025-03-10' });
    income(0, -300, { date: '2025-03-20', refund_of_id: lost.id });
    expect(unwrap(reports.summary(YEAR)).rows.map((row) => row.category)).toEqual(['Salary']);
    expect(unwrap(reports.monthlyTimeline(YEAR)).by_row.map((row) => row.category_id)).toEqual([salary.id]);
    expect(unwrap(reports.summary({ ...YEAR, to: '2025-03-15' })).rows.map((row) => [row.category, row.total])).toEqual(
      [['Unknown', 300]],
    );
  });
});
