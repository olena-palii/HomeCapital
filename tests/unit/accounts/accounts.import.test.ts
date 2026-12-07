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

  it('export writes the type and the status with a capital letter, and import reads them back', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', status: 'closed' });
    const columns = ['institution', 'name', 'type', 'status'] as AccountField[];
    const file = unwrap(services.accounts.export({}, columns));
    expect(file).toEqual([columns, ['Monobank', 'Black', 'Card', 'Closed']]);

    const result = services.accounts.import([columns, ['Monobank', 'White', 'Card', 'Closed']]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.accounts.list({ search: 'White' }).items.map((a) => [a.type, a.status])).toEqual([
      ['card', 'closed'],
    ]);
  });

  it('import reads the last four digits of a full card number or IBAN', () => {
    const services = newServices();
    addBank(services, 'Monobank');
    const result = services.accounts.import([
      ['institution', 'name', 'last_four'],
      ['Monobank', 'Card', '5375 4141 0000 2234'],
      ['Monobank', 'Iban', 'UA213223130000026007233566001'],
      ['Monobank', 'Short', '5565'],
      ['Monobank', 'Letters', 'UA21322313000002600723356600AB'],
      ['Monobank', 'Few', '123'],
    ]);
    expect([result.imported, result.failed]).toEqual([3, 2]);
    expect(services.accounts.list({ sortBy: 'id' }).items.map((a) => [a.name, a.last_four])).toEqual([
      ['Card', '2234'],
      ['Iban', '6001'],
      ['Short', '5565'],
    ]);
    expect(result.failedRows.map((row) => row[row.length - 1])).toEqual([
      'Error',
      'Last four digits must be 4 digits',
      'Last four digits must be 4 digits',
    ]);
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

  it('export writes identifiers as "1234; 9012", and import reads them', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '1234', identifiers: ['9012'] });
    addAccount(services, { institution_id: mono.id, name: 'White' });
    const columns = ['institution', 'name', 'last_four', 'identifiers'] as AccountField[];
    expect(unwrap(services.accounts.export({}, columns))).toEqual([
      columns,
      ['Monobank', 'Black', '1234', '1234; 9012'],
      ['Monobank', 'White', '', ''],
    ]);
    const result = services.accounts.import([columns, ['Monobank', 'Gray', '5678', '5678; E-Money ;UA 12']]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.accounts.list({ search: 'Gray' }).items.map((account) => account.identifiers)).toEqual([
      ['5678', 'E-Money', 'UA 12'],
    ]);
  });
});
