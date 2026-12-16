import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { importOperations, setStartBalance } from '../account-balances/statements';
import { capitalSetup, unwrap } from './helpers';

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
      debts: 0,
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

  it('the capital of a day counts what the accounts held by their start balances and transactions', () => {
    const { services, reports, black, wallet } = capitalSetup();
    setStartBalance(services, black.id, { date: '2025-01-01', amount: 1000, currency: 'EUR' });
    importOperations(services, black.id, [
      { date: '2025-03-01', amount: -250 },
      { date: '2026-01-05', amount: 9999 },
    ]);
    importOperations(services, wallet.id, [{ date: '2025-06-01', amount: 40 }]);
    unwrap(
      services.balances.create({
        date: '2025-12-31',
        original_amount: 5,
        original_currency: 'EUR',
        account_id: black.id,
      }),
    );
    expect(reports.on('2025-12-31', 'EUR').totals).toMatchObject({ banks: 750, cash: 40, net_worth: 790 });
  });
});
