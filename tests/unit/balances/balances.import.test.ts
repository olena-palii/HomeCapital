import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import type { BalanceField } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newBalanceServices } from './helpers';

const HEADER = ['date', 'institution', 'account', 'account_type', 'last_four', 'original_amount', 'original_currency'];
/** A row of 10 EUR on 2026-03-10 of the account these cells name. */
const row = (institution: string, account: string, type = '', lastFour = '', currency = 'EUR') => [
  '2026-03-10',
  institution,
  account,
  type,
  lastFour,
  '10',
  currency,
];
const accountIds = (services: ReturnType<typeof newBalanceServices>) =>
  services.balances.list({ sortBy: 'id', sortOrder: 'asc' }).items.map((b) => b.account_id);

describe('BalanceService.import', () => {
  it('finds the account of a row by institution, account name, and last four digits', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    const black1 = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    const black2 = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '5678' });
    const plain = addAccount(services, { institution_id: mono.id, name: 'Black' });
    const other = addAccount(services, { institution_id: privat.id, name: 'Black', last_four: '1234' });
    const result = services.balances.import([
      HEADER,
      row('monobank', 'black', '', '5678'),
      row('Monobank', 'Black', 'account', '1234'),
      row('Monobank', 'Black'),
      row('Privatbank', 'Black', '', '1234'),
    ]);
    expect([result.imported, result.failed, result.created]).toEqual([4, 0, {}]);
    expect(accountIds(services)).toEqual([black2.id, black1.id, plain.id, other.id]);
  });

  it('a row without last four digits finds the only account of that institution and name, whatever its digits', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'White', type: 'card', last_four: '4444' });
    const result = services.balances.import([HEADER, row('Monobank', 'Black'), row('monobank', 'black', 'Card')]);
    expect([result.imported, result.failed, result.created]).toEqual([2, 0, {}]);
    expect(accountIds(services)).toEqual([black.id, black.id]);
  });

  it('a row without last four digits adds an account when several accounts of that name have digits', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '7777' });
    const result = services.balances.import([HEADER, row('Monobank', 'Black')]);
    expect([result.imported, result.failed, result.created]).toEqual([1, 0, { account: 1 }]);
    const added = services.accounts.find({ institution: 'Monobank', name: 'Black' });
    expect(added?.last_four).toBeNull();
    expect(accountIds(services)).toEqual([added?.id]);
  });

  it('a row without last four digits finds the only active account of several of that institution and name', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const card = { institution_id: mono.id, name: 'Black', type: 'card' };
    addAccount(services, { ...card, last_four: '1234', status: 'closed' });
    const active = addAccount(services, { ...card, last_four: '7777' });
    addAccount(services, { ...card, last_four: '9999', status: 'closed' });
    const result = services.balances.import([HEADER, row('Monobank', 'Black')]);
    expect([result.imported, result.failed, result.created]).toEqual([1, 0, {}]);
    expect(accountIds(services)).toEqual([active.id]);
  });

  it('finds and adds an account by the last four digits of a full card number or IBAN', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const card = addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '2234' });
    const result = services.balances.import([
      HEADER,
      row('Monobank', 'Black', '', '5375 4141 0000 2234'),
      row('Monobank', 'Black', '', 'UA213223130000026007233566001'),
    ]);
    expect([result.imported, result.failed, result.created]).toEqual([2, 0, { account: 1 }]);
    const added = services.accounts.find({ institution: 'Monobank', name: 'Black', last_four: '6001' });
    expect(accountIds(services)).toEqual([card.id, added?.id]);
  });

  it('an export with the columns that name the account is imported back into the same accounts', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const accounts = [
      addAccount(services, {
        institution_id: mono.id,
        name: 'Black',
        type: 'card',
        last_four: '2234',
        currency: 'UAH',
      }),
      addAccount(services, {
        institution_id: mono.id,
        name: 'Black',
        type: 'card',
        last_four: '5565',
        currency: 'UAH',
      }),
      addAccount(services, { name: 'Friend' }),
    ];
    for (const account of accounts)
      unwrap(
        services.balances.create({
          date: '2026-03-10',
          account_id: account.id,
          original_amount: 10,
          original_currency: account.currency ?? 'EUR',
        }),
      );
    const file = unwrap(services.balances.export({}, HEADER as BalanceField[]));

    const result = services.balances.import(file);

    expect([result.imported, result.duplicates, result.failed, result.created]).toEqual([0, 3, 0, {}]);
    expect(services.accounts.list().total).toBe(3);
  });

  it('reads a blank institution as Cash, and finds a given institution by its name before the code of a broker', () => {
    const services = newBalanceServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB Broker', code: 'XTB', kind: 'broker' }));
    const named = unwrap(services.institutions.create({ name: 'IBKR', kind: 'bank' }));
    unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const wallet = addAccount(services, { name: 'Wallet' });
    const inXtb = addAccount(services, { institution_id: xtb.id, name: 'Main' });
    const inNamed = addAccount(services, { institution_id: named.id, name: 'Main' });
    const result = services.balances.import([
      HEADER,
      row('', 'Wallet', 'card', '1234'),
      row('Cash', 'wallet'),
      row('xtb', 'Main'),
      row('xtb broker', 'Main'),
      row('ibkr', 'Main'),
    ]);
    expect([result.imported, result.failed, result.created]).toEqual([5, 0, {}]);
    expect(accountIds(services)).toEqual([wallet.id, wallet.id, inXtb.id, inXtb.id, inNamed.id]);
  });

  it('adds a missing institution as a bank and a missing account as an active multi-currency account of the type of the row, once per file', () => {
    const services = newBalanceServices();
    const file = [
      HEADER,
      row('Revolut', 'Main', 'Card', '1234', 'EUR'),
      row('Revolut', 'Main', 'Card', '1234', 'USD'),
      row('Revolut', 'Savings'),
      row('', 'Wallet'),
    ];
    const result = services.balances.import(file);
    expect([result.imported, result.failed]).toEqual([4, 0]);
    expect(result.created).toEqual({ account: 3, institution: 1 });
    const revolut = services.institutions.find('Revolut');
    expect(revolut).toMatchObject({ name: 'Revolut', kind: 'bank', origin: 'imported' });
    expect(
      services.accounts.choices().map((a) => [a.label, a.type, a.currency, a.status, a.origin, a.institution_id]),
    ).toEqual([
      ['Cash - Wallet', 'account', null, 'active', 'imported', CASH_INSTITUTION_ID],
      ['Revolut - Main •• 1234', 'card', null, 'active', 'imported', revolut!.id],
      ['Revolut - Savings', 'account', null, 'active', 'imported', revolut!.id],
    ]);

    const second = services.balances.import(file);
    expect([second.imported, second.duplicates, second.created]).toEqual([0, 4, {}]);
    expect(services.institutions.list().total).toBe(1);
    expect(services.accounts.list().total).toBe(3);
  });

  it('fails a row without an account name, and a row in another currency than the currency of its account', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', currency: 'UAH' });
    const result = services.balances.import([
      HEADER,
      row('Monobank', ''),
      row('Monobank', 'Black', '', '', 'EUR'),
      row('Monobank', 'Black', '', '', 'UAH'),
    ]);
    expect([result.imported, result.failed]).toEqual([1, 2]);
    expect(result.failedRows).toEqual([
      [...HEADER, 'Error'],
      [...row('Monobank', ''), 'Account is required'],
      [...row('Monobank', 'Black', '', '', 'EUR'), 'UAH Account is selected'],
    ]);
  });
});
