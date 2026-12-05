import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('CryptoCurrencyService: import and export', () => {
  it('imports the code and the name, and skips a row whose code is stored', () => {
    const { cryptoCurrencies } = newServices();
    unwrap(cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
    const result = cryptoCurrencies.import([
      ['code', 'name'],
      ['btc', 'Bitcoin'],
      ['usdt', 'Tether USD'],
      ['EUR', 'Euro coin'],
    ]);
    expect(result).toMatchObject({ imported: 1, duplicates: 1, failed: 1 });
    expect(cryptoCurrencies.list().items.map(({ code, name, origin }) => ({ code, name, origin }))).toEqual([
      { code: 'BTC', name: 'Bitcoin', origin: 'imported' },
      { code: 'USDT', name: 'Tether', origin: 'manual' },
    ]);
  });

  it('asks an import file for the code, and optionally the name', () => {
    const { cryptoCurrencies } = newServices();
    expect(cryptoCurrencies.describe().importFields).toEqual({ required: ['code'], optional: ['name'] });
  });

  it('exports the code, the name, and the quantity, and imports the file back', () => {
    const { cryptoCurrencies } = newServices();
    unwrap(cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
    unwrap(cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
    const file = unwrap(cryptoCurrencies.export({}, ['code', 'name', 'quantity']));
    expect(file).toEqual([
      ['code', 'name', 'quantity'],
      ['BTC', 'Bitcoin', '0'],
      ['USDT', 'Tether', '0'],
    ]);
    const other = newServices().cryptoCurrencies;
    expect(other.import(file)).toMatchObject({ imported: 2, failed: 0 });
    expect(other.list().items.map(({ code, name }) => ({ code, name }))).toEqual([
      { code: 'BTC', name: 'Bitcoin' },
      { code: 'USDT', name: 'Tether' },
    ]);
  });
});
