import { describe, it, expect } from 'vitest';
import { newIncomeReportServices } from './helpers';

const PERIOD = { from: '2025-01-01', to: '2025-12-31' };

describe('IncomeReportService.totals and totalsBy', () => {
  it('totals names the incomes and the dividends without a rate apart from the fees linked to them', () => {
    const { reports, category, income, dividend, tax, commission } = newIncomeReportServices();
    const salary = category('Salary');
    const paid = income(salary.id, 1000, { original_currency: 'PLN' });
    tax(50, { withheld: true, income_id: paid.id, original_currency: 'GBP' });
    const kept = income(salary.id, 500);
    commission(5, { external: true, income_id: kept.id, original_currency: 'CHF' });
    dividend(80, { original_currency: 'USD' });
    const totals = reports.totals(PERIOD, 'EUR');
    expect(totals.unconverted_records).toEqual({ count: 2, currencies: ['PLN', 'USD'] });
    expect(totals.unconverted).toEqual({ count: 4, currencies: ['CHF', 'GBP', 'PLN', 'USD'] });
  });

  it('totalsBy splits a period by month and by year, the fees without a rate with the record they are linked to, and adds up to totals', () => {
    const { reports, category, income, dividend, tax, commission } = newIncomeReportServices();
    const salary = category('Salary', { 2024: 10, 2025: 20 });
    income(salary.id, 9999, { date: '2024-11-30' });
    income(salary.id, 1000, { date: '2024-12-01' });
    const paid = income(salary.id, 2000, { date: '2025-01-31' });
    commission(40, { external: true, income_id: paid.id });
    tax(30, { external: true, withheld: true, income_id: paid.id, date: '2025-02-03', original_currency: 'GBP' });
    income(salary.id, -300, { date: '2025-02-15', refund_of_id: paid.id });
    income(salary.id, 700, { date: '2025-03-10', original_currency: 'PLN' });
    dividend(250, { date: '2025-03-20' });
    income(salary.id, 9999, { date: '2025-04-01' });
    const period = { from: '2024-12-01', to: '2025-03-31' };
    const months = reports.totalsBy(period, 'EUR', 'month');
    expect([...months.keys()]).toEqual(['2024-12', '2025-01', '2025-02', '2025-03']);
    expect(months.get('2025-01')).toMatchObject({
      gross: 2040,
      incomes: 2040,
      dividends: 0,
      unconverted: { count: 1, currencies: ['GBP'] },
      unconverted_records: { count: 0, currencies: [] },
    });
    expect(months.get('2025-02')).toMatchObject({ gross: -300, unconverted: { count: 0, currencies: [] } });
    expect(months.get('2025-03')).toMatchObject({
      gross: 250,
      incomes: 0,
      dividends: 250,
      unconverted: { count: 1, currencies: ['PLN'] },
      unconverted_records: { count: 1, currencies: ['PLN'] },
    });
    const years = reports.totalsBy(period, 'EUR', 'year');
    expect([...years.keys()]).toEqual(['2024', '2025']);
    expect(years.get('2024')).toMatchObject({ gross: 1000, expected_tax: 100 });
    const totals = reports.totals(period, 'EUR');
    for (const split of [months, years]) {
      const parts = [...split.values()];
      const sum = (pick: (part: (typeof parts)[number]) => number) =>
        parts.reduce((total, part) => total + pick(part), 0);
      expect(sum((part) => part.gross)).toBeCloseTo(totals.gross);
      expect(sum((part) => part.incomes)).toBeCloseTo(totals.incomes);
      expect(sum((part) => part.dividends)).toBeCloseTo(totals.dividends);
      expect(sum((part) => part.active)).toBeCloseTo(totals.active);
      expect(sum((part) => part.passive)).toBeCloseTo(totals.passive);
      expect(sum((part) => part.expected_tax)).toBeCloseTo(totals.expected_tax);
      expect(sum((part) => part.passive_expected_tax)).toBeCloseTo(totals.passive_expected_tax);
      expect(sum((part) => part.unconverted.count)).toBe(totals.unconverted.count);
      expect(sum((part) => part.unconverted_records.count)).toBe(totals.unconverted_records.count);
    }
  });
});
