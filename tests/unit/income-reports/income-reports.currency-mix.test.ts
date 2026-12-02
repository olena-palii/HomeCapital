import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService.currencyMix', () => {
  it('has the gross per original currency of the records, largest first, with its share and count, and the rate matches', () => {
    const { reports, category, income, dividend, commission, rate } = newIncomeReportServices();
    const salary = category('Salary');
    rate('2025-06-10', 'EUR', 'USD', 2);
    const paid = income(salary.id, 200, { original_currency: 'USD' });
    commission(50, { external: true, income_id: paid.id });
    dividend(100, { original_currency: 'USD' });
    income(salary.id, 100);
    income(salary.id, 500, { original_currency: 'PLN' });
    const mix = unwrap(reports.currencyMix(YEAR));
    expect(mix.period).toEqual({ from: YEAR.from, to: YEAR.to });
    expect(mix.rows).toEqual([
      { currency: 'USD', amount: 200, percent: (200 / 300) * 100, count: 2 },
      { currency: 'EUR', amount: 100, percent: (100 / 300) * 100, count: 1 },
    ]);
    expect(mix.rate_matches).toEqual({ exact: 3, nearest: 0, cross: 0, missing: 1, exact_percent: 75 });
  });
});
