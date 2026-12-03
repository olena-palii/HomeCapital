import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from '../tax-fee-reports/helpers';

/**
 * One set of taxes and fees: direct, withheld, and External taxes with and without a country, a return, commissions
 * of every type on accounts and External, a refund, transfers with hidden fees, one lowered by a linked External
 * commission, incomes and dividends with linked charges, and a tax, a commission, and a hidden fee without a rate.
 */
function taxesFeesData() {
  const setup = newTaxFeeReportServices();
  const { category, income, dividend, tax, commission, transfer, black, brokerAccount } = setup;
  const salary = category('Salary', { 2025: 20 });
  const paid = income(salary.id, 3000, { date: '2025-01-31' });
  commission(40, { type: 'banking', external: true, income_id: paid.id, date: '2025-01-31' });
  tax(500, { withheld: true, income_id: paid.id, date: '2025-01-31', country: 'UA' });
  income(salary.id, 2000, { date: '2025-07-15' });
  const paidOut = dividend(250, { date: '2025-05-10' });
  tax(37.5, { withheld: true, dividend_id: paidOut.id, date: '2025-05-10', country: 'US' });
  tax(60, { external: true, type: 'military', date: '2025-08-20' });
  const direct = tax(300, { type: 'tax', date: '2025-04-01', year: 2024 });
  tax(-50, { refund_of_id: direct.id, date: '2025-09-01' });
  tax(120, { type: 'social', date: '2025-11-30', country: 'UA' });
  tax(70, { original_currency: 'PLN', date: '2025-03-03' });
  tax(200, { date: '2026-02-10', year: 2025 });
  commission(12, { type: 'atm', account_id: black.id, date: '2025-02-14' });
  const trade = commission(25, { type: 'broker', account_id: brokerAccount.id, investment: true, date: '2025-06-01' });
  commission(-5, { type: 'broker', account_id: brokerAccount.id, refund_of_id: trade.id, date: '2025-06-20' });
  commission(8, { type: 'unknown', date: '2025-10-01' });
  commission(3, { type: 'banking', original_currency: 'GBP', date: '2025-10-02' });
  transfer(97, { sent_date: '2025-03-10', received_date: '2025-03-10' });
  const moved = transfer(90, { sent_date: '2025-09-01', received_date: '2025-09-02' });
  commission(4, { type: 'banking', external: true, transfer_id: moved.id, date: '2025-09-01' });
  transfer(95, {
    sent_currency: 'USD',
    received_currency: 'USD',
    sent_date: '2025-12-01',
    received_date: '2025-12-01',
  });
  return setup;
}

const PERIODS = [YEAR, { ...YEAR, to: '2025-06-15' }, { ...YEAR, from: '2025-05-01' }];

describe('Taxes and fees in several reports', () => {
  it('totals gives the taxes, direct and withheld, the commissions, the hidden fees, and the fees of a period, equal to the summary of that period', () => {
    const { reports } = taxesFeesData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      expect(reports.totals({ from: period.from, to: period.to }, period.currency)).toEqual({
        taxes: summary.taxes,
        direct_taxes: summary.direct_taxes,
        withheld_taxes: summary.withheld_taxes,
        commissions: summary.commissions,
        hidden_fees: summary.hidden_fees,
        fees: summary.fees,
        unconverted: summary.unconverted,
      });
    }
    expect(reports.totals({ from: YEAR.from, to: YEAR.to }, 'EUR')).toEqual({
      taxes: 967.5,
      direct_taxes: 370,
      withheld_taxes: 597.5,
      commissions: 84,
      hidden_fees: 9,
      fees: 93,
      unconverted: { count: 3, currencies: ['GBP', 'PLN', 'USD'] },
    });
  });

  it('the gross income of the summary is equal to the gross of the income report of the same period', () => {
    const { reports, services } = taxesFeesData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      expect(summary.gross_income).toBe(unwrap(services.incomeReports.summary(period)).totals.total);
    }
    expect(unwrap(reports.summary(YEAR)).gross_income).toBe(5290);
  });

  it('the taxes due of the summary are equal to the taxes due of that tax year, and the hidden fees to the hidden fees of the period of FeeService', () => {
    const { reports, services } = taxesFeesData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      expect(summary.taxes_due).toEqual(services.taxesDue.forTaxYear(2025, 'EUR'));
      expect(summary.hidden_fees).toBe(services.fees.transferHiddenFees(summary.period, 'EUR').total);
    }
  });

  it('the taxes of the summary are equal to the sum of the months of the timeline and to the sum of the countries', () => {
    const { reports } = taxesFeesData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const months = unwrap(reports.monthlyTimeline(period)).points;
      const countries = unwrap(reports.taxesByCountry(period));
      expect(months.reduce((sum, point) => sum + point.taxes, 0)).toBeCloseTo(summary.taxes, 9);
      expect(countries.reduce((sum, row) => sum + row.amount, 0)).toBeCloseTo(summary.taxes, 9);
      expect(summary.taxes_by_type.reduce((sum, row) => sum + row.total, 0)).toBeCloseTo(summary.taxes, 9);
    }
  });

  it('the points of the trends are equal to the years of the history', () => {
    const { reports } = taxesFeesData();
    const options = { currency: 'EUR', from: 2024, to: 2026, current_period: { from: '2026-01-01', to: '2026-06-15' } };
    const history = unwrap(reports.history(options));
    const trends = unwrap(reports.trends(options));
    const byKey = new Map(trends.rows.map((row) => [row.key, row]));
    for (let i = 0; i < history.length; i++) {
      const h = history[i];
      expect(byKey.get('taxes')?.points[i]).toEqual({ year: h.year, amount: h.taxes, partial: h.partial });
      expect(byKey.get('commissions')?.points[i]).toEqual({
        year: h.year,
        amount: h.commissions,
        partial: h.partial,
      });
      expect(byKey.get('hidden_fees')?.points[i]).toEqual({
        year: h.year,
        amount: h.hidden_fees,
        partial: h.partial,
      });
      for (const [type, amount] of Object.entries(h.by_tax_type)) {
        const row = byKey.get(`tax:${type as keyof typeof h.by_tax_type}`);
        if (row) expect(row.points[i]).toEqual({ year: h.year, amount, partial: h.partial });
        else expect(amount).toBe(0);
      }
    }
  });
});
