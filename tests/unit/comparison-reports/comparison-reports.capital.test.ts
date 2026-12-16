import { describe, it, expect } from 'vitest';
import { comparisonSetup, unwrap, YEARS } from './helpers';

/**
 * At the end of 2024: VT worth 1,100 EUR, Black 500 EUR, the Wallet of Cash 100 EUR, nothing due. At the end of 2025:
 * VT worth 1,200 EUR, Black 800 EUR, the Wallet 50 EUR, 100 EUR of taxes due.
 */
function twoYears() {
  const setup = comparisonSetup();
  const { black, wallet, balance, buy, close, taxRates, income } = setup;
  buy(10, 100, { date: '2024-06-10' });
  close('VT', '2024-12-31', 110);
  close('VT', '2025-12-31', 120);
  balance(black.id, '2024-12-31', 500);
  balance(wallet.id, '2024-12-31', 100);
  balance(black.id, '2025-12-31', 800);
  balance(wallet.id, '2025-12-31', 50);
  taxRates({ 2025: 10 });
  income(1000);
  return setup;
}

describe('ComparisonReportService.capital', () => {
  it('the capital of a side is of the last day of its period: the net worth, the liquid cash, the investments, and the taxes due, each with its change', () => {
    const { comparisons } = twoYears();
    const capital = unwrap(comparisons.capital(YEARS));
    expect(capital.first).toEqual({ period: YEARS.first, as_of: '2024-12-31' });
    expect(capital.second).toEqual({ period: YEARS.second, as_of: '2025-12-31' });
    expect(capital.net_worth).toEqual({
      first: 1700,
      second: 1950,
      change: { amount: 250, percent: (250 / 1700) * 100 },
    });
    expect(capital.liquid_cash).toEqual({ first: 600, second: 750, change: { amount: 150, percent: 25 } });
    expect(capital.investments).toEqual({
      first: 1100,
      second: 1200,
      change: { amount: 100, percent: (100 / 1100) * 100 },
    });
    expect(capital.taxes_due).toEqual({ first: 0, second: 100, change: { amount: 100, percent: null } });
  });

  it('the runway of the net worth and of the liquid cash of each side has its change in months', () => {
    const { comparisons, expense } = twoYears();
    expense(2400, { date: '2024-06-10' });
    expense(1200);
    expect(unwrap(comparisons.capital(YEARS)).runway).toEqual({
      net_worth: {
        first: { total_months: 8, years: 0, months: 8 },
        second: { total_months: 19, years: 1, months: 7 },
        change_months: 11,
      },
      liquid_cash: {
        first: { total_months: 3, years: 0, months: 3 },
        second: { total_months: 7, years: 0, months: 7 },
        change_months: 4,
      },
    });
  });

  it('a side without expenses has no runway, and the change is none', () => {
    const { comparisons, expense } = twoYears();
    expense(1200);
    const { runway } = unwrap(comparisons.capital(YEARS));
    expect(runway.net_worth).toEqual({
      first: null,
      second: { total_months: 19, years: 1, months: 7 },
      change_months: null,
    });
    expect(runway.liquid_cash.change_months).toBeNull();
  });

  it('the rows by type are the investments, the banks, and the cash before taxes, with their shares of the capital before taxes and the shift', () => {
    const { comparisons } = twoYears();
    const { by_type } = unwrap(comparisons.capital(YEARS));
    expect(by_type.map(({ key, name, first, second, change }) => [key, name, first, second, change.amount])).toEqual([
      ['investments', 'Investments', 1100, 1200, 100],
      ['banks', 'Banks', 500, 800, 300],
      ['cash', 'Cash', 100, 50, -50],
    ]);
    const shares = [
      [1100 / 1700, 1200 / 2050],
      [500 / 1700, 800 / 2050],
      [100 / 1700, 50 / 2050],
    ];
    by_type.forEach((row, index) => {
      const [first, second] = shares[index].map((share) => share * 100);
      expect(row.first_share).toBeCloseTo(first, 6);
      expect(row.second_share).toBeCloseTo(second, 6);
      expect(row.share_shift).toBeCloseTo(second - first, 6);
    });
  });

  it('the rows by currency have every currency either side holds, largest first by both sides together; a currency one side lacks is 0 there', () => {
    const { comparisons, black, balance, rate } = twoYears();
    rate('2024-12-31', 'GBP', 'EUR', 1.2);
    rate('2025-12-31', 'USD', 'EUR', 0.9);
    balance(black.id, '2024-12-31', 100, { original_currency: 'GBP' });
    balance(black.id, '2025-12-31', 200, { original_currency: 'USD' });
    balance(black.id, '2025-12-31', 0, { original_currency: 'GBP' });
    const { by_currency } = unwrap(comparisons.capital(YEARS));
    expect(by_currency.map(({ key, name, first, second }) => [key, name, first, second])).toEqual([
      ['EUR', 'EUR', 1700, 2050],
      ['USD', 'USD', 0, 180],
      ['GBP', 'GBP', 120, 0],
    ]);
    expect(by_currency[1]).toMatchObject({ first_share: 0, change: { amount: 180, percent: null } });
    expect(by_currency[1].second_share).toBeCloseTo((180 / 2230) * 100, 6);
    expect(by_currency[2].first_share).toBeCloseTo((120 / 1820) * 100, 6);
    expect(by_currency[2].share_shift).toBeCloseTo(-(120 / 1820) * 100, 6);
  });

  it('the warnings of the portfolio and what has no rate are given per side', () => {
    const { comparisons, black, balance, sell, buy } = twoYears();
    sell(1, 10, { stock: 'DDD', date: '2024-05-01' });
    balance(black.id, '2025-12-31', 70, { original_currency: 'CHF' });
    buy(2, 50, { stock: 'CCC', date: '2025-03-01' });
    const capital = unwrap(comparisons.capital(YEARS));
    expect(capital.unconverted).toEqual({
      first: { count: 0, currencies: [] },
      second: { count: 1, currencies: ['CHF'] },
    });
    expect(capital.warnings.first.oversold.map((row) => row.ticker)).toEqual(['DDD']);
    expect(capital.warnings.first.missing_prices.map((row) => row.ticker)).not.toContain('CCC');
    expect(capital.warnings.second.missing_prices.map((row) => row.ticker)).toContain('CCC');
  });

  it('gives the debts of each side, and its parts by type have no Debts', () => {
    const { services, comparisons } = twoYears();
    unwrap(
      services.debts.create({ name: 'Bank', direction: 'borrowed', currency: 'EUR', amount: 300, start: '2025-02-01' }),
    );
    const capital = unwrap(comparisons.capital(YEARS));
    expect(capital.debts).toEqual({ first: 0, second: 300, change: { amount: 300, percent: null } });
    expect(capital.net_worth.second).toBe(1950 - 300);
    expect(capital.by_type.map((row) => row.key)).toEqual(['investments', 'banks', 'cash']);
  });
});
