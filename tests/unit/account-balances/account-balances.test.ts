import { describe, it, expect } from 'vitest';
import { balanceSetup, unwrap } from './helpers';

describe('AccountBalanceService.on', () => {
  it('the balance of an account on a day is its latest record of the year on or before the day, with its date', () => {
    const { balances, black, balance } = balanceSetup();
    balance(black.id, '2025-12-31', 9999);
    balance(black.id, '2026-01-31', 100);
    balance(black.id, '2026-02-28', 250);
    expect(balances.on('2026-03-10', 'EUR')).toEqual({
      as_of: '2026-03-10',
      items: [
        {
          account_id: black.id,
          account: 'Black',
          last_four: null,
          account_type: 'account',
          account_currency: null,
          institution_id: black.institution_id,
          institution: 'Monobank',
          kind: 'bank',
          original_currency: 'EUR',
          original_amount: 250,
          amount: 250,
          date: '2026-02-28',
        },
      ],
      banks: 250,
      cash: 0,
      total: 250,
      unconverted: { count: 0, currencies: [] },
    });
  });

  it('sums several records of that date in one currency, and a record after the day is not counted', () => {
    const { balances, black, balance } = balanceSetup();
    balance(black.id, '2026-01-31', 9999);
    balance(black.id, '2026-02-28', 100);
    balance(black.id, '2026-02-28', 50);
    balance(black.id, '2026-03-11', 9999);
    expect(balances.on('2026-03-10', 'EUR')).toMatchObject({
      items: [{ original_amount: 150, amount: 150, date: '2026-02-28' }],
      total: 150,
    });
  });

  it('a multi-currency account has an item per currency; a currency without a record in the year holds nothing while another currency of the account has one', () => {
    const { balances, black, balance, rate } = balanceSetup();
    rate('2026-03-10', 'USD', 'EUR', 0.9);
    rate('2026-03-10', 'GBP', 'EUR', 1.2);
    balance(black.id, '2025-12-31', 9999, { original_currency: 'GBP' });
    balance(black.id, '2026-02-28', 100);
    balance(black.id, '2026-01-31', 200, { original_currency: 'USD' });
    expect(balances.on('2026-03-10', 'EUR').items).toMatchObject([
      { original_currency: 'EUR', original_amount: 100, amount: 100, date: '2026-02-28' },
      { original_currency: 'USD', original_amount: 200, amount: 180, date: '2026-01-31' },
    ]);
  });

  it('an account without a record in the year up to the day holds what it held on December 31 of the year before, and nothing when that year has no record either', () => {
    const { balances, black, wallet, balance } = balanceSetup();
    balance(black.id, '2024-06-30', 9999);
    balance(black.id, '2025-11-30', 300);
    balance(black.id, '2025-11-30', 20, { original_currency: 'UAH' });
    balance(black.id, '2026-03-11', 9999);
    balance(wallet.id, '2024-12-31', 9999);
    expect(balances.on('2026-03-10', 'EUR').items).toMatchObject([
      { account: 'Black', original_currency: 'EUR', original_amount: 300, date: '2025-11-30' },
      { account: 'Black', original_currency: 'UAH', original_amount: 20, date: '2025-11-30' },
    ]);
    expect(balances.on('2026-03-11', 'EUR').items).toMatchObject([
      { account: 'Black', original_currency: 'EUR', original_amount: 9999, date: '2026-03-11' },
    ]);
  });

  it('an account of the institution Cash is cash, an account of a bank, of a broker, or of an exchange is a bank; a closed account counts; the totals of the banks and of the cash add up', () => {
    const { services, balances, black, wallet, balance } = balanceSetup();
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const exchange = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const ibkr = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const spot = unwrap(services.accounts.create({ institution_id: exchange.id, name: 'Spot' }));
    const closed = unwrap(
      services.accounts.create({ institution_id: black.institution_id, name: 'Old', status: 'closed' }),
    );
    balance(black.id, '2026-02-28', 100);
    balance(ibkr.id, '2026-02-28', 200);
    balance(spot.id, '2026-02-28', 300);
    balance(closed.id, '2026-02-28', 400);
    balance(wallet.id, '2026-02-28', 50);
    const held = balances.on('2026-03-10', 'EUR');
    expect(held.items.map((item) => [item.institution, item.account, item.kind])).toEqual([
      ['Binance', 'Spot', 'bank'],
      ['Cash', 'Wallet', 'cash'],
      ['Interactive Brokers', 'Main', 'bank'],
      ['Monobank', 'Black', 'bank'],
      ['Monobank', 'Old', 'bank'],
    ]);
    expect(held).toMatchObject({ banks: 1000, cash: 50, total: 1050 });
  });

  it('converts at the rate of the day asked, not of the date of the record; without a rate an amount counts as 0 and is named in unconverted', () => {
    const { balances, black, wallet, balance, rate } = balanceSetup();
    rate('2026-01-31', 'USD', 'EUR', 0.5);
    rate('2026-03-10', 'USD', 'EUR', 0.9);
    balance(black.id, '2026-01-31', 100, { original_currency: 'USD' });
    balance(black.id, '2026-01-31', 10, { original_currency: 'PLN' });
    balance(black.id, '2026-01-31', 20, { original_currency: 'PLN' });
    balance(wallet.id, '2026-01-31', 30, { original_currency: 'CZK' });
    const held = balances.on('2026-03-10', 'EUR');
    expect(held.items).toMatchObject([
      { original_currency: 'CZK', original_amount: 30, amount: 0 },
      { original_currency: 'PLN', original_amount: 30, amount: 0 },
      { original_currency: 'USD', original_amount: 100, amount: 90 },
    ]);
    expect(held).toMatchObject({ total: 90, unconverted: { count: 3, currencies: ['CZK', 'PLN'] } });
  });
});

describe('AccountBalanceService.onDays', () => {
  it('gives every day asked, oldest first, each equal to on of that day', () => {
    const { balances, black, wallet, balance, rate } = balanceSetup();
    rate('2025-06-30', 'USD', 'EUR', 0.8);
    rate('2026-02-28', 'USD', 'EUR', 0.9);
    balance(black.id, '2024-12-31', 50);
    balance(black.id, '2025-03-31', 100);
    balance(black.id, '2025-12-31', 200, { original_currency: 'USD' });
    balance(wallet.id, '2026-02-01', 30);
    const days = ['2026-02-28', '2025-01-15', '2025-06-30'];
    const all = balances.onDays(days, 'EUR');
    expect(all.map((held) => held.as_of)).toEqual(['2025-01-15', '2025-06-30', '2026-02-28']);
    expect(all).toEqual(['2025-01-15', '2025-06-30', '2026-02-28'].map((day) => balances.on(day, 'EUR')));
    expect(all.map((held) => held.total)).toEqual([50, 100, 310]);
  });
});
