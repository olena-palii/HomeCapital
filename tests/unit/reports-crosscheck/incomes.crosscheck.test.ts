import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from '../income-reports/helpers';

/**
 * One set of incomes and dividends: categories with and without a rate, passive incomes, refunds, External charges,
 * charges on an account, linked taxes, direct taxes, and a record and a fee without a rate.
 */
function incomesData() {
  const setup = newIncomeReportServices();
  const { category, income, dividend, tax, commission, account } = setup;
  const salary = category('Salary', { 2024: 18, 2025: 20 });
  const rent = category('Rent', { 2025: 10 });
  const gifts = category('Gifts');
  const interest = category('Interest', { 2025: 0 });
  const paid = income(salary.id, 3000, { date: '2025-01-31' });
  commission(40, { external: true, income_id: paid.id });
  tax(500, { withheld: true, income_id: paid.id });
  income(salary.id, -300, { date: '2025-02-15', refund_of_id: paid.id });
  income(salary.id, 3200, { date: '2025-06-30', passive: true });
  const let_ = income(rent.id, 800, { date: '2025-04-01' });
  tax(60, { external: true, withheld: true, income_id: let_.id });
  commission(15, { account_id: account.id, income_id: let_.id });
  income(rent.id, 700, { date: '2025-12-31', original_currency: 'PLN' });
  const given = income(gifts.id, 400, { date: '2025-08-20' });
  tax(25, { withheld: true, income_id: given.id, original_currency: 'GBP' });
  income(interest.id, 90, { date: '2025-09-01', passive: true });
  income(salary.id, 9000, { date: '2024-12-31' });
  income(salary.id, 9000, { date: '2026-01-01' });
  const paidOut = dividend(250, { date: '2025-05-10' });
  tax(37.5, { withheld: true, dividend_id: paidOut.id });
  commission(5, { external: true, dividend_id: paidOut.id });
  dividend(-50, { date: '2025-05-20', refund_of_id: paidOut.id });
  tax(200, { date: '2026-02-10', year: 2025 });
  return { ...setup, salary, rent };
}

describe('Incomes in several reports', () => {
  it('totals gives the gross, incomes, dividends, active, passive, expected tax, and passive expected tax of a period, equal to the totals of the summary of that period', () => {
    const { reports, services } = incomesData();
    for (const period of [YEAR, { ...YEAR, to: '2025-06-15' }, { ...YEAR, from: '2025-05-01' }]) {
      const summary = unwrap(reports.summary(period));
      const totals = services.incomeReports.totals({ from: period.from, to: period.to }, period.currency);
      // The summary does not show the passive expected tax: its value is checked for the whole year below.
      expect(totals).toMatchObject({
        gross: summary.totals.total,
        incomes: summary.rows.filter((row) => row.source === 'incomes').reduce((sum, row) => sum + row.total, 0),
        dividends: summary.structure.dividends,
        active: summary.totals.active,
        passive: summary.totals.passive,
        expected_tax: summary.totals.expected_tax,
        unconverted: summary.unconverted,
      });
    }
    expect(services.incomeReports.totals({ from: YEAR.from, to: YEAR.to }, 'EUR')).toEqual({
      gross: 7495,
      incomes: 7290,
      dividends: 205,
      active: 4000,
      passive: 3495,
      expected_tax: 1311.5,
      passive_expected_tax: 677.5,
      unconverted: { count: 2, currencies: ['GBP', 'PLN'] },
      unconverted_records: { count: 1, currencies: ['PLN'] },
    });
  });

  it('for a whole calendar year the gross and the expected tax of every category with a rate are equal in the summary and in the taxes due of that tax year', () => {
    const { reports, services, salary, rent } = incomesData();
    const rows = unwrap(reports.summary(YEAR)).rows;
    const due = services.taxesDue.forTaxYear(2025, 'EUR');
    expect(due.by_category.map((row) => row.category_id).sort()).toEqual([salary.id, rent.id].sort());
    for (const taxed of due.by_category) {
      const row = rows.find((r) => r.source === 'incomes' && r.category_id === taxed.category_id);
      expect(row).toMatchObject({ total: taxed.gross, expected_tax: taxed.expected, tax_rate: taxed.tax_rate });
    }
  });
});
