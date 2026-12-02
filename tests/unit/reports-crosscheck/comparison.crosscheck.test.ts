import { describe, it, expect } from 'vitest';
import { comparisonSetup, unwrap } from '../comparison-reports/helpers';

/**
 * One set of data over 2024 and 2025: incomes with taxes and commissions, trades of two stocks in two currencies with
 * a sale, closes, balances of a bank, a broker, and Cash in two currencies, and expenses every month, refunds and a
 * currency without a rate among them.
 */
function comparisonData() {
  const setup = comparisonSetup();
  const { black, main, wallet, balance, buy, sell, close, stock, rate, taxRates, income, tax, commission, expense } =
    setup;
  rate('2024-01-01', 'USD', 'EUR', 0.95);
  rate('2025-01-01', 'USD', 'EUR', 0.9);
  rate('2025-12-31', 'USD', 'EUR', 0.8);
  buy(10, 100, { date: '2024-03-10' });
  buy(5, 40, { date: '2025-02-10', stock: 'AAA', original_currency: 'USD' });
  stock('AAA', { currency: 'USD' });
  sell(4, 130, { date: '2025-05-20' });
  buy(3, 110, { date: '2025-09-15' });
  for (const [date, vt, aaa] of [
    ['2024-06-20', 102, 35],
    ['2024-12-31', 105, 38],
    ['2025-06-14', 118, 47],
    ['2025-12-31', 140, 50],
  ] as const) {
    close('VT', date, vt);
    close('AAA', date, aaa);
  }
  balance(black.id, '2024-06-20', 2500);
  balance(black.id, '2024-12-31', 3000);
  balance(wallet.id, '2024-12-31', 200);
  balance(black.id, '2025-06-14', 3500);
  balance(black.id, '2025-12-31', 4000);
  balance(black.id, '2025-12-31', 500, { original_currency: 'USD' });
  balance(main.id, '2025-12-31', 700);
  balance(wallet.id, '2025-12-31', 150);
  taxRates({ 2024: 10, 2025: 20 });
  income(5000, { date: '2024-04-10' });
  income(300, { date: '2024-07-10', original_currency: 'GBP' });
  income(12000, { date: '2025-03-10' });
  income(2400, { date: '2025-08-10', passive: true });
  tax(400, { date: '2024-09-01' });
  tax(1000, { date: '2025-09-01' });
  commission(15, { date: '2024-03-10' });
  commission(25, { date: '2025-09-15' });
  for (const year of [2024, 2025])
    for (let month = 1; month <= 12; month += 1)
      expense(600 + month * 10, {
        date: `${year}-${String(month).padStart(2, '0')}-15`,
        mandatory: month % 2 === 0,
      });
  expense(-120, { date: '2025-03-20' });
  expense(50, { date: '2025-03-12', original_currency: 'CHF' });
  return setup;
}

/** Pairs of sides: whole years, a part of a year against a later one, and a side without a whole month. */
const PAIRS = [
  { first: { from: '2024-01-01', to: '2024-12-31' }, second: { from: '2025-01-01', to: '2025-12-31' } },
  { first: { from: '2024-02-10', to: '2024-06-20' }, second: { from: '2025-01-15', to: '2025-06-14' } },
  { first: { from: '2025-03-05', to: '2025-03-25' }, second: { from: '2024-05-01', to: '2025-12-31' } },
].map((pair) => ({ currency: 'EUR', ...pair }));

const CASH_FLOW_KEYS = [
  'gross_income',
  'taxes',
  'fees',
  'expenses',
  'net_invested',
  'net_savings',
  'liquid_cash',
] as const;

describe('The comparison in several reports', () => {
  it('each side of the cash flow comparison is equal to the summary of the Cash Flow report of that period', () => {
    const { services, comparisons } = comparisonData();
    for (const pair of PAIRS) {
      const comparison = unwrap(comparisons.cashFlow(pair));
      for (const side of ['first', 'second'] as const) {
        const summary = unwrap(services.cashFlowReports.summary({ currency: pair.currency, ...pair[side] }));
        expect(comparison[side].monthly).toEqual(summary.whole_months);
        for (const key of CASH_FLOW_KEYS) {
          const row = comparison.rows.find((one) => one.key === key);
          expect(row?.[side]).toBeCloseTo(summary[key], 9);
          expect(row?.[`${side}_monthly`]).toBeCloseTo(summary.monthly_average[key], 9);
        }
        expect(comparison.unconverted[side]).toEqual(summary.unconverted);
      }
    }
  });

  it('each side of the capital comparison is equal to the end of the summary of the Capital report of that period, with its composition and its runway', () => {
    const { services, comparisons } = comparisonData();
    for (const pair of PAIRS) {
      const comparison = unwrap(comparisons.capital(pair));
      for (const side of ['first', 'second'] as const) {
        const summary = unwrap(services.capitalReports.summary({ currency: pair.currency, ...pair[side] }));
        expect(comparison[side].as_of).toBe(summary.end.as_of);
        for (const key of ['net_worth', 'liquid_cash', 'investments', 'taxes_due'] as const)
          expect(comparison[key][side]).toBe(summary.end[key]);
        for (const key of ['net_worth', 'liquid_cash'] as const)
          expect(comparison.runway[key][side]).toEqual(summary.runway[key]);
        for (const slice of [...summary.composition.by_type, ...summary.composition.by_currency]) {
          const row = [...comparison.by_type, ...comparison.by_currency].find((one) => one.key === slice.key);
          expect(row?.[side]).toBe(slice.amount);
          expect(row?.[`${side}_share`]).toBe(slice.percent);
        }
        expect(comparison.warnings[side]).toEqual({
          unconverted: summary.unconverted,
          oversold: summary.oversold,
          missing_prices: summary.missing_prices,
        });
        expect(comparison.unconverted[side]).toEqual(summary.unconverted);
      }
    }
  });

  it('the expenses row of the cash flow comparison is equal to the total of the expenses comparison, in totals and in averages per month', () => {
    const { services, comparisons } = comparisonData();
    for (const pair of PAIRS) {
      const expenses = unwrap(comparisons.cashFlow(pair)).rows.find((row) => row.key === 'expenses');
      const { totals } = unwrap(services.expenseReports.comparison(pair));
      expect(expenses?.first).toBeCloseTo(totals.first, 9);
      expect(expenses?.second).toBeCloseTo(totals.second, 9);
      expect(expenses?.first_monthly).toBeCloseTo(totals.first_monthly, 9);
      expect(expenses?.second_monthly).toBeCloseTo(totals.second_monthly, 9);
    }
  });
});
