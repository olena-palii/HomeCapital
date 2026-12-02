import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

describe('TaxFeeReportService.summary, totals', () => {
  it('fees are the commissions plus the hidden fees, the burden is the taxes plus the fees, with the percent of the taxes of the burden', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(300);
    commission(60, { type: 'banking', account_id: black.id });
    transfer(60);
    expect(unwrap(reports.summary(YEAR))).toMatchObject({
      taxes: 300,
      commissions: 60,
      hidden_fees: 40,
      fees: 100,
      burden: 400,
      taxes_percent: 75,
    });
  });

  it('the effective tax rate is the taxes against the gross income of the period, incomes and dividends as whole amounts, and null without a gross above 0', () => {
    const { reports, tax, commission, category, income, dividend } = newTaxFeeReportServices();
    const salary = category('Salary');
    const paid = income(salary.id, 1000);
    commission(50, { external: true, income_id: paid.id });
    dividend(200);
    tax(125);
    tax(40, { date: '2024-06-10' });
    expect(unwrap(reports.summary(YEAR))).toMatchObject({ gross_income: 1250, effective_tax_rate: 10 });
    expect(unwrap(reports.summary({ ...YEAR, from: '2024-01-01', to: '2024-12-31' }))).toMatchObject({
      gross_income: 0,
      effective_tax_rate: null,
    });
  });

  it('the taxes due are of the tax year of the start of the period, also for a period that ends before the year', () => {
    const { reports, tax, category, income } = newTaxFeeReportServices();
    const salary = category('Salary', { 2025: 20 });
    income(salary.id, 1000);
    tax(50, { date: '2025-09-01' });
    const quarter = unwrap(reports.summary({ ...YEAR, to: '2025-03-31' })).taxes_due;
    expect(quarter).toMatchObject({ tax_year: 2025, expected: 200, paid: 50, due: 150 });
    const winter = unwrap(reports.summary({ ...YEAR, from: '2025-11-01', to: '2026-02-28' })).taxes_due;
    expect(winter.tax_year).toBe(2025);
  });

  it('a partial year compares its burden with the year before by its run-rate, and has the averages of the taxes and of the fees per whole month', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(1000, { date: '2024-03-01' });
    commission(200, { date: '2024-04-01', type: 'banking', account_id: black.id });
    tax(100, { date: '2025-01-10' });
    tax(200, { date: '2025-03-10' });
    tax(300, { date: '2025-06-10' });
    commission(50, { date: '2025-02-10', type: 'banking', account_id: black.id });
    transfer(90, { sent_date: '2025-05-10', received_date: '2025-05-10' });
    const summary = unwrap(reports.summary({ ...YEAR, to: '2025-06-15' }));
    expect(summary.yoy_percent).toBeCloseTo(-28);
    expect(summary).toMatchObject({
      is_partial: true,
      burden: 660,
      annualized_total: 864,
      previous_year_total: 1200,
      taxes_monthly_average: 60,
      fees_monthly_average: 12,
    });
    expect(unwrap(reports.summary({ ...YEAR, from: '2024-01-01', to: '2024-12-31' }))).toMatchObject({
      annualized_total: null,
      previous_year_total: null,
      yoy_percent: null,
    });
  });

  it('a tax, a commission, or a hidden fee without a rate counts as 0 and is named in unconverted; the rate matches are counted', () => {
    const { reports, tax, commission, transfer } = newTaxFeeReportServices();
    tax(100);
    tax(70, { original_currency: 'PLN' });
    commission(10, { type: 'unknown' });
    commission(5, { type: 'unknown', original_currency: 'GBP' });
    transfer(95, { sent_currency: 'USD', received_currency: 'USD' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary).toMatchObject({ taxes: 100, commissions: 10, hidden_fees: 0 });
    expect(summary.unconverted).toEqual({ count: 3, currencies: ['GBP', 'PLN', 'USD'] });
    expect(summary.rate_matches).toEqual({ exact: 2, nearest: 0, cross: 0, missing: 2, exact_percent: 50 });
  });
});
