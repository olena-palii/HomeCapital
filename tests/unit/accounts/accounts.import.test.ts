import { describe, it, expect } from 'vitest';
import type { AccountField } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

describe('AccountService import and export', () => {
  it('export writes Multi-currency for an account without a currency', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', currency: 'UAH' });
    addAccount(services, { institution_id: mono.id, name: 'White' });
    const columns = ['institution', 'name', 'currency'] as AccountField[];
    expect(unwrap(services.accounts.export({}, columns))).toEqual([
      columns,
      ['Monobank', 'Black', 'UAH'],
      ['Monobank', 'White', 'Multi-currency'],
    ]);
  });

  it('export writes the status with a capital letter, and import reads it back', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', status: 'closed' });
    const columns = ['institution', 'name', 'status'] as AccountField[];
    const file = unwrap(services.accounts.export({}, columns));
    expect(file).toEqual([columns, ['Monobank', 'Black', 'Closed']]);

    const result = services.accounts.import([columns, ['Monobank', 'White', 'Closed']]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.accounts.list({ search: 'White' }).items.map((a) => a.status)).toEqual(['closed']);
  });

  it('import reads a blank currency or Multi-currency in any case as none', () => {
    const services = newServices();
    addBank(services, 'Monobank');
    const result = services.accounts.import([
      ['institution', 'name', 'currency'],
      ['Monobank', 'Blank', ''],
      ['Monobank', 'Text', 'multi-CURRENCY'],
      ['Monobank', 'Code', 'usd'],
    ]);
    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(services.accounts.list({ sortBy: 'id' }).items.map((a) => a.currency)).toEqual([null, null, 'USD']);
  });

  it('import and export of accounts read and write account_number and iban, and not type or last_four', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    addAccount(services, { institution_id: fio.id, name: 'UAH', iban: 'UA44 1234 5600 0000 0012 3456 0005' });
    const columns = services.accounts.describe().exportColumns;
    expect(columns).toEqual(expect.arrayContaining(['account_number', 'iban']));
    expect(columns).not.toEqual(expect.arrayContaining(['type']));
    expect(columns).not.toEqual(expect.arrayContaining(['last_four']));
    const file = unwrap(services.accounts.export({}, ['name', 'account_number', 'iban'] as AccountField[]));
    expect(file.slice(1).map((row) => row.slice(1))).toEqual([
      ['4711223344/2010', ''],
      ['', 'UA44 1234 5600 0000 0012 3456 0005'],
    ]);
    expect(services.accounts.describe().importFields.optional).not.toContain('last_four');

    const result = services.accounts.import([
      ['institution', 'name', 'account_number', 'iban', 'type', 'last_four'],
      ['Fio', 'Savings', ' 1111111111/2010 ', 'CZ6508000000192000145399', 'Card', '1234'],
      ['Fio', 'Wrong', '', 'not an iban', '', ''],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(services.accounts.list({ search: 'Savings' }).items[0]).toMatchObject({
      account_number: '1111111111/2010',
      iban: 'CZ6508000000192000145399',
    });
    expect(result.failedRows[1][result.failedRows[1].length - 1]).toBe(
      'IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits',
    );
  });
});
