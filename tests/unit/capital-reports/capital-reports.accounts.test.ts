import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { importOperations, setStartBalance } from '../account-balances/statements';
import { capitalSetup, unwrap, YEAR } from './helpers';

/**
 * At the end of 2025: Black holds 500 EUR and 100 USD (90 EUR), the IBKR account Main 300 EUR, the Wallet of Cash
 * 50 EUR, and a balance in PLN has no rate; 2,000 EUR of taxes are due.
 */
function accountsData() {
  const setup = capitalSetup();
  const { black, main, wallet, balance, rate, taxRates, income } = setup;
  rate('2025-12-31', 'USD', 'EUR', 0.9);
  balance(black.id, '2025-06-30', 9999);
  balance(black.id, '2025-12-31', 500);
  balance(black.id, '2025-11-30', 100, { original_currency: 'USD' });
  balance(main.id, '2025-12-31', 300);
  balance(wallet.id, '2025-12-31', 50);
  balance(wallet.id, '2025-12-31', 20, { original_currency: 'PLN' });
  taxRates({ 2025: 20 });
  income(10000);
  return setup;
}

describe('CapitalReportService.accounts', () => {
  it('lists every account with a balance on the last day, largest first, with its share, and a multi-currency account with its currencies, their original amounts, and their shares', () => {
    const { reports, bank, ibkr, black, main, wallet } = accountsData();
    const { rows } = unwrap(reports.accounts(YEAR));
    expect(rows.map((row) => [row.account, row.amount, row.currency])).toEqual([
      ['Black', 590, null],
      ['Main', 300, 'EUR'],
      ['Wallet', 50, null],
    ]);
    expect(rows[0]).toMatchObject({
      account_id: black.id,
      account_number: null,
      iban: null,
      institution_id: bank.id,
      institution: 'Monobank',
      kind: 'bank',
    });
    expect(rows[0].percent).toBeCloseTo((590 / 940) * 100, 6);
    expect(
      rows[0].currencies.map(({ currency, original_amount, amount, date }) => [
        currency,
        original_amount,
        amount,
        date,
      ]),
    ).toEqual([
      ['EUR', 500, 500, '2025-12-31'],
      ['USD', 100, 90, '2025-11-30'],
    ]);
    expect(rows[0].currencies[1].percent).toBeCloseTo((90 / 590) * 100, 6);
    expect(rows[1]).toMatchObject({ account_id: main.id, institution_id: ibkr.id, kind: 'bank' });
    expect(rows[2]).toMatchObject({ account_id: wallet.id, institution_id: CASH_INSTITUTION_ID, kind: 'cash' });
    expect(rows[2].currencies.map((currency) => [currency.currency, currency.amount])).toEqual([
      ['EUR', 50],
      ['PLN', 0],
    ]);
  });

  it('has the totals of the banks and of the cash, the taxes due, and the total after them', () => {
    const { reports } = accountsData();
    const report = unwrap(reports.accounts(YEAR));
    expect(report).toMatchObject({
      as_of: '2025-12-31',
      banks: 890,
      cash: 50,
      total: 940,
      taxes_due: 2000,
      net_total: -1060,
      unconverted: { count: 1, currencies: ['PLN'] },
    });
  });

  it('leaves out an account that holds 0 in every currency, and keeps the currencies of 0 of an account that holds something', () => {
    const { reports, black, main, wallet, balance, rate } = capitalSetup();
    rate('2025-12-31', 'USD', 'EUR', 0.9);
    balance(black.id, '2025-12-31', 0);
    balance(main.id, '2025-12-31', 0);
    balance(main.id, '2025-12-31', 0, { original_currency: 'USD' });
    balance(wallet.id, '2025-12-31', 0);
    balance(wallet.id, '2025-12-31', 50, { original_currency: 'USD' });
    const { rows } = unwrap(reports.accounts(YEAR));
    expect(rows.map((row) => row.account)).toEqual(['Wallet']);
    expect(rows[0].currencies.map((currency) => [currency.currency, currency.original_amount])).toEqual([
      ['USD', 50],
      ['EUR', 0],
    ]);
    expect(unwrap(reports.summary(YEAR)).accounts).toBe(1);
  });

  it('an account item carries the date of its last transaction', () => {
    const { services, reports, black } = capitalSetup();
    setStartBalance(services, black.id, { date: '2025-01-01', amount: 100, currency: 'EUR' });
    importOperations(services, black.id, [
      { date: '2025-03-04', amount: 1 },
      { date: '2025-08-09', amount: 1 },
    ]);
    const { rows } = unwrap(reports.accounts(YEAR));
    expect(rows[0].currencies.map((currency) => currency.date)).toEqual(['2025-08-09']);
  });

  it('accounts of equal amount go by institution name, then account name', () => {
    const { reports, services, black, main, wallet, euro, balance } = capitalSetup();
    const second = unwrap(services.accounts.create({ institution_id: black.institution_id, name: 'Alpha' }));
    for (const id of [black.id, main.id, wallet.id, euro.id, second.id]) balance(id, '2025-12-31', 100);
    const { rows } = unwrap(reports.accounts(YEAR));
    expect(rows.map((row) => `${row.institution}/${row.account}`)).toEqual([
      'Binance/Euro',
      'Cash/Wallet',
      'Interactive Brokers/Main',
      'Monobank/Alpha',
      'Monobank/Black',
    ]);
  });
});
