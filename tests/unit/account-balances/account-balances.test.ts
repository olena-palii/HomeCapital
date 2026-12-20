import { describe, it, expect } from 'vitest';
import { balanceSetup, unwrap } from './helpers';
import { importOperations } from './statements';

describe('AccountBalanceService.on', () => {
  it('the balance of an account on a day is its start balance plus its transactions from the date of the start balance to the day', () => {
    const { balances, black, start, transaction } = balanceSetup();
    start(black.id, '2026-01-01', 10000);
    transaction(black.id, '2026-01-01', -2400);
    transaction(black.id, '2026-03-01', 50);
    expect(balances.onDays(['2026-01-31'], 'EUR')[0]).toEqual({
      as_of: '2026-01-31',
      items: [
        {
          account_id: black.id,
          account: 'Black',
          account_number: null,
          iban: null,
          account_currency: null,
          institution_id: black.institution_id,
          institution: 'Monobank',
          kind: 'bank',
          original_currency: 'EUR',
          original_amount: 7600,
          amount: 7600,
          date: '2026-01-01',
        },
      ],
      banks: 7600,
      cash: 0,
      total: 7600,
      unconverted: { count: 0, currencies: [] },
    });
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].total).toBe(7650);
  });

  it('a transaction on the date of the start balance counts, and one before that date does not', () => {
    const { balances, black, start, transaction } = balanceSetup();
    start(black.id, '2026-02-01', 1000);
    transaction(black.id, '2026-01-31', 9999);
    transaction(black.id, '2026-02-01', -100);
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].total).toBe(900);
  });

  it('an account without a start balance starts at 0 and counts all its transactions', () => {
    const { balances, black, transaction } = balanceSetup();
    transaction(black.id, '2024-05-01', 100);
    transaction(black.id, '2026-02-01', -30.1);
    transaction(black.id, '2026-02-01', 0.2);
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].items).toMatchObject([{ original_amount: 70.1 }]);
  });

  it('before the date of its start balance an account holds 0 in that currency', () => {
    const { balances, black, start, transaction } = balanceSetup();
    start(black.id, '2026-02-01', 1000);
    transaction(black.id, '2026-01-15', 50);
    expect(balances.onDays(['2026-01-31'], 'EUR')[0].items).toMatchObject([{ original_amount: 0 }]);
  });

  it('a transaction after the day is not counted', () => {
    const { balances, black, transaction } = balanceSetup();
    transaction(black.id, '2026-03-10', 100);
    transaction(black.id, '2026-03-11', 9999);
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].total).toBe(100);
  });

  it('an ignored transaction counts', () => {
    const { services, balances, black, transaction } = balanceSetup();
    transaction(black.id, '2026-03-01', 100);
    unwrap(services.transactions.ignore(services.transactions.list().items.map((item) => item.id)));
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].total).toBe(100);
  });

  it('a multi-currency account has an item per currency, each from its own start balance and its own transactions', () => {
    const { balances, black, start, transaction, rate } = balanceSetup();
    rate('2026-03-10', 'USD', 'EUR', 0.5);
    start(black.id, '2026-02-01', 100);
    start(black.id, '2026-03-01', 10, 'USD');
    transaction(black.id, '2026-02-15', 7);
    transaction(black.id, '2026-02-15', 9999, 'USD');
    transaction(black.id, '2026-03-02', 4, 'USD');
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].items).toMatchObject([
      { original_currency: 'EUR', original_amount: 107, amount: 107 },
      { original_currency: 'USD', original_amount: 14, amount: 7 },
    ]);
  });

  it('the balance of an account on December 31 leaves out a row of a Prague statement dated January 1 at 00:30', () => {
    const { services, balances, black } = balanceSetup();
    importOperations(
      services,
      black.id,
      [
        { date: '2025-12-31', amount: 100, values: { time: '23:50' } },
        { date: '2026-01-01', amount: 7, values: { time: '00:30' } },
      ],
      { time_zone: 'Europe/Prague' },
    );
    expect(balances.onDays(['2025-12-31'], 'EUR')[0].total).toBe(100);
    expect(balances.onDays(['2026-01-01'], 'EUR')[0].total).toBe(107);
  });

  it('a written balance does not change what the account held', () => {
    const { balances, black, wallet, transaction, written } = balanceSetup();
    transaction(black.id, '2026-02-01', 100);
    written(black.id, '2026-03-01', 9999);
    written(wallet.id, '2026-03-01', 9999);
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].items).toMatchObject([{ account: 'Black', original_amount: 100 }]);
  });

  it('the balance after of the bank does not change what the account held', () => {
    const { services, balances, black } = balanceSetup();
    importOperations(services, black.id, [{ date: '2026-02-01', amount: 100, values: { bank_balance_after: '9999' } }]);
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].total).toBe(100);
  });

  it('an account and currency is in the answer when it has a start balance or a transaction on or before the day, and not otherwise', () => {
    const { balances, black, wallet, start, transaction } = balanceSetup();
    start(black.id, '2026-03-10', 0);
    start(black.id, '2026-03-11', 5, 'USD');
    transaction(wallet.id, '2026-03-10', 20);
    transaction(wallet.id, '2026-03-11', 20, 'CZK');
    expect(
      balances.onDays(['2026-03-10'], 'EUR')[0].items.map((item) => [item.account, item.original_currency]),
    ).toEqual([
      ['Wallet', 'EUR'],
      ['Black', 'EUR'],
    ]);
  });

  it('the date of an item is the date of its last transaction on or before the day, and of its start balance without one', () => {
    const { balances, black, wallet, start, transaction } = balanceSetup();
    start(black.id, '2026-01-01', 100);
    transaction(black.id, '2026-02-03', 1);
    transaction(black.id, '2026-02-20', 1);
    transaction(black.id, '2026-03-11', 1);
    start(wallet.id, '2026-01-05', 100);
    expect(balances.onDays(['2026-03-10'], 'EUR')[0].items.map((item) => [item.account, item.date])).toEqual([
      ['Wallet', '2026-01-05'],
      ['Black', '2026-02-20'],
    ]);
  });

  it('an account of the institution Cash is cash, every other account is a bank; a closed account counts; the totals are the sums of the items', () => {
    const { services, balances, black, wallet, transaction } = balanceSetup();
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const exchange = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const ibkr = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const spot = unwrap(services.accounts.create({ institution_id: exchange.id, name: 'Spot' }));
    const old = unwrap(services.accounts.create({ institution_id: black.institution_id, name: 'Old' }));
    transaction(black.id, '2026-02-28', 100);
    transaction(ibkr.id, '2026-02-28', 200);
    transaction(spot.id, '2026-02-28', 300);
    transaction(old.id, '2026-02-28', 400);
    transaction(wallet.id, '2026-02-28', 50);
    unwrap(services.accounts.update(old.id, { status: 'closed' }));
    const held = balances.onDays(['2026-03-10'], 'EUR')[0];
    expect(held.items.map((item) => [item.institution, item.account, item.kind])).toEqual([
      ['Binance', 'Spot', 'bank'],
      ['Cash', 'Wallet', 'cash'],
      ['Interactive Brokers', 'Main', 'bank'],
      ['Monobank', 'Black', 'bank'],
      ['Monobank', 'Old', 'bank'],
    ]);
    expect(held).toMatchObject({ banks: 1000, cash: 50, total: 1050 });
  });

  it('converts at the rate of the day asked; without a rate an amount counts as 0 and is named in unconverted once per account and currency', () => {
    const { balances, black, wallet, transaction, rate } = balanceSetup();
    rate('2026-01-31', 'USD', 'EUR', 0.5);
    rate('2026-03-10', 'USD', 'EUR', 0.9);
    transaction(black.id, '2026-01-31', 100, 'USD');
    transaction(black.id, '2026-01-30', 10, 'PLN');
    transaction(black.id, '2026-01-31', 20, 'PLN');
    transaction(wallet.id, '2026-01-31', 30, 'CZK');
    const held = balances.onDays(['2026-03-10'], 'EUR')[0];
    expect(held.items).toMatchObject([
      { original_currency: 'CZK', original_amount: 30, amount: 0 },
      { original_currency: 'PLN', original_amount: 30, amount: 0 },
      { original_currency: 'USD', original_amount: 100, amount: 90 },
    ]);
    expect(held).toMatchObject({ total: 90, unconverted: { count: 2, currencies: ['CZK', 'PLN'] } });
  });
});

describe('AccountBalanceService.onDays', () => {
  it('onDays gives every day asked, oldest first, each equal to on of that day', () => {
    const { balances, black, wallet, start, transaction, rate } = balanceSetup();
    rate('2025-06-30', 'USD', 'EUR', 0.8);
    rate('2026-02-28', 'USD', 'EUR', 0.9);
    start(black.id, '2024-12-31', 50);
    transaction(black.id, '2025-03-31', 50);
    transaction(black.id, '2025-12-31', 200, 'USD');
    transaction(wallet.id, '2026-02-01', 30);
    const days = ['2026-02-28', '2025-01-15', '2025-06-30'];
    const all = balances.onDays(days, 'EUR');
    expect(all.map((held) => held.as_of)).toEqual(['2025-01-15', '2025-06-30', '2026-02-28']);
    expect(all).toEqual(['2025-01-15', '2025-06-30', '2026-02-28'].map((day) => balances.onDays([day], 'EUR')[0]));
    expect(all.map((held) => held.total)).toEqual([50, 100, 310]);
  });
});

describe('AccountBalanceService.held', () => {
  it('held gives every account and currency with its balance on the day, without conversion', () => {
    const { balances, black, wallet, transaction, start } = balanceSetup();
    start(wallet.id, '2026-02-01', 30, 'CZK');
    transaction(black.id, '2026-02-10', 100, 'USD');
    transaction(black.id, '2026-02-11', 5);
    expect(
      balances
        .heldOnDays(['2026-03-10'])[0]
        .map((item) => [item.account, item.original_currency, item.original_amount, item.last_transaction]),
    ).toEqual([
      ['Wallet', 'CZK', 30, null],
      ['Black', 'EUR', 5, '2026-02-11'],
      ['Black', 'USD', 100, '2026-02-10'],
    ]);
  });
});
