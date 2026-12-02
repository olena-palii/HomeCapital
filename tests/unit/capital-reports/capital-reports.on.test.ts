import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { capitalSetup } from './helpers';

describe('CapitalReportService.on', () => {
  it('gives the capital of a day with its composition by type, by institution, and by currency, its monthly expenses, and its runway', () => {
    const { reports, black, main, wallet, ibkr, bank, balance, buy, close, stock, rate, taxRates, income, expense } =
      capitalSetup();
    rate('2025-12-31', 'USD', 'EUR', 0.9);
    buy(10, 100);
    buy(5, 40, { stock: 'AAA' });
    stock('AAA', { currency: 'USD' });
    close('VT', '2025-12-31', 120);
    close('AAA', '2025-12-31', 50);
    balance(black.id, '2025-12-31', 500);
    balance(black.id, '2025-12-31', 100, { original_currency: 'USD' });
    balance(main.id, '2025-12-31', 300);
    balance(wallet.id, '2025-12-31', 50);
    taxRates({ 2025: 10 });
    income(10000);
    expense(1200);
    const capital = reports.on('2025-12-31', 'EUR');
    expect(capital.totals).toEqual({
      as_of: '2025-12-31',
      investments: 1425,
      banks: 890,
      cash: 50,
      liquid_before_taxes: 940,
      taxes_due: 1000,
      liquid_cash: -60,
      net_worth: 1365,
    });
    const amounts = (slices: { key: string; amount: number }[]) => slices.map(({ key, amount }) => [key, amount]);
    expect(amounts(capital.composition.by_type)).toEqual([
      ['investments', 1425],
      ['banks', 890],
      ['cash', 50],
    ]);
    expect(amounts(capital.composition.by_institution)).toEqual([
      [String(ibkr.id), 1725],
      [String(bank.id), 590],
      [String(CASH_INSTITUTION_ID), 50],
    ]);
    expect(amounts(capital.composition.by_currency)).toEqual([
      ['EUR', 2050],
      ['USD', 315],
    ]);
    expect(capital.composition.by_type[0].percent).toBeCloseTo((1425 / 2365) * 100, 6);
    expect(capital.monthly_expenses).toBe(100);
    expect(capital.runway).toEqual({
      net_worth: { total_months: 13, years: 1, months: 1 },
      liquid_cash: { total_months: 0, years: 0, months: 0 },
    });
    expect(capital.unconverted).toEqual({ count: 0, currencies: [] });
    expect(capital.oversold).toEqual([]);
  });
});
