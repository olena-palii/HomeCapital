import { describe, it, expect } from 'vitest';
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
      row('Monobank', 'Black', 'card', '1234'),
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

  it('with columns given, the cells of an account column left out of them are not read', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'White', type: 'card', last_four: '5678' });
    const columns = { date: 'date', original_amount: 'original_amount', original_currency: 'original_currency' };
    const none = services.balances.import([HEADER, row('Monobank', 'Black', 'card', '1234')], { columns });
    expect([none.imported, none.failed]).toEqual([0, 1]);
    expect(none.failedRows[1].slice(-1)).toEqual(['Account is required']);
    const byName = services.balances.import([HEADER, row('Monobank', 'Black', 'card', '5678')], {
      columns: { ...columns, account: 'account' },
    });
    expect([byName.imported, byName.failed]).toEqual([1, 0]);
  });

  it('a row that matches several accounts fails and names what it gave', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '7777' });
    const result = services.balances.import([HEADER, row('Monobank', 'Black')]);
    expect([result.imported, result.failed, result.created]).toEqual([0, 1, {}]);
    expect(result.failedRows[1]).toEqual([
      ...row('Monobank', 'Black'),
      'Several accounts match institution=Monobank, name=Black',
    ]);
    expect(services.accounts.list().total).toBe(2);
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

  it('a row whose account is not found fails under the account and adds neither an account nor an institution', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '2234' });
    const rows = [
      row('Monobank', 'Blak'),
      row('Revolut', 'Main', 'Card', '1234'),
      row('Monobank', 'Black', '', 'UA213223130000026007233566001'),
    ];
    const result = services.balances.import([HEADER, ...rows]);
    expect([result.imported, result.failed, result.created]).toEqual([0, 3, {}]);
    expect(result.failedRows).toEqual([
      [...HEADER, 'Error'],
      [...rows[0], "Couldn't find the account by institution=Monobank, name=Blak"],
      [...rows[1], "Couldn't find the account by institution=Revolut, type=Card, name=Main, last 4 digits=1234"],
      [...rows[2], "Couldn't find the account by institution=Monobank, name=Black, last 4 digits=6001"],
    ]);
    expect(services.accounts.list().total).toBe(1);
    expect(services.institutions.find('Revolut')).toBeNull();
  });

  it('a row without an account name is imported when its other cells name one account', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const revolut = addBank(services, 'Revolut');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '2234' });
    addAccount(services, { institution_id: mono.id, name: 'Savings' });
    const main = addAccount(services, { institution_id: revolut.id, name: 'Main' });
    const wallet = addAccount(services, { name: 'Wallet' });
    const result = services.balances.import([
      HEADER,
      row('', '', '', '5375 4141 0000 2234'),
      row('Revolut', ''),
      row('Monobank', '', 'Card'),
      row('', 'wallet'),
      row('', ''),
    ]);
    expect([result.imported, result.failed, result.created]).toEqual([4, 1, {}]);
    expect(accountIds(services)).toEqual([black.id, main.id, black.id, wallet.id]);
    expect(result.failedRows[1]).toEqual([...row('', ''), 'Account is required']);
  });

  it('a row that names the account of a stored balance by other parts is its duplicate', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '2234' });
    const first = services.balances.import([HEADER, row('Monobank', 'Black', 'Card', '2234')]);
    expect([first.imported, first.duplicates, first.failed]).toEqual([1, 0, 0]);
    for (const cells of [row('', 'black'), row('', '', '', '2234'), row('monobank', '')]) {
      const again = services.balances.import([HEADER, cells]);
      expect([again.imported, again.duplicates, again.failed]).toEqual([0, 1, 0]);
    }
  });

  it('names the date, the amount, and the currency as required, and every part of the account as optional', () => {
    const { importFields } = newBalanceServices().balances.describe();
    expect(importFields.required).toEqual(['date', 'original_amount', 'original_currency']);
    expect(importFields.optional).toEqual(['institution', 'account_type', 'account', 'last_four', 'description']);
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

  it('fails a row in another currency than the currency of its account', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', currency: 'UAH' });
    const result = services.balances.import([
      HEADER,
      row('Monobank', 'Black', '', '', 'EUR'),
      row('Monobank', 'Black', '', '', 'UAH'),
    ]);
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(result.failedRows).toEqual([
      [...HEADER, 'Error'],
      [...row('Monobank', 'Black', '', '', 'EUR'), 'UAH Account is selected'],
    ]);
  });
});
