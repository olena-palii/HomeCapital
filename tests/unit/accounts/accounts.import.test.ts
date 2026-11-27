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

  it('export writes the type Crypto, and import reads a crypto account back on a crypto exchange only', () => {
    const services = newServices();
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    addBank(services, 'Monobank');
    addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    const columns = ['institution', 'name', 'type', 'currency'] as AccountField[];
    const file = unwrap(services.accounts.export({}, columns));
    expect(file).toEqual([columns, ['Binance', 'Spot', 'Crypto', 'Multi-currency']]);

    const result = services.accounts.import([
      columns,
      ['Binance', 'Earn', 'crypto', ''],
      ['Monobank', 'Coins', 'Crypto', ''],
      ['Binance', 'Tether', 'Crypto', 'EUR'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 2]);
    expect(result.failedRows.map((row) => row[row.length - 1])).toEqual([
      'Error',
      'A crypto account needs a crypto exchange',
      'A crypto account is multi-currency',
    ]);
    expect(services.accounts.list({ search: 'Earn' }).items.map((a) => a.type)).toEqual(['crypto']);
  });

  it('the lookup of an import finds a crypto account by its type', () => {
    const services = newServices();
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    addAccount(services, { institution_id: binance.id, name: 'Euro', currency: 'EUR' });
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    expect(unwrap(services.accounts.lookup({ institution: 'Binance', type: 'Crypto' })).id).toBe(spot.id);
  });
});
