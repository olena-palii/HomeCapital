import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('CryptoCurrencyService: code and name', () => {
  it('takes a code of 2 to 10 letters and digits', () => {
    const { cryptoCurrencies } = newServices();
    for (const code of ['OP', '1INCH', 'C98', 'ABCDEFGHIJ'])
      expect(unwrap(cryptoCurrencies.create({ code, name: code })).code).toBe(code);
    for (const code of ['B', 'ABCDEFGHIJK', 'US DT', 'US-DT', 'ЮСДТ'])
      expect(cryptoCurrencies.create({ code, name: 'Coin' })).toEqual({
        ok: false,
        issues: [{ field: 'code', message: `Invalid code: ${code.toUpperCase()}. Expected format: USDT` }],
      });
    expect(cryptoCurrencies.create({ code: '', name: 'Coin' })).toEqual({
      ok: false,
      issues: [{ field: 'code', message: 'Code is required' }],
    });
  });

  it('rejects the code of another crypto currency, ignoring case', () => {
    const { cryptoCurrencies } = newServices();
    unwrap(cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
    expect(cryptoCurrencies.create({ code: 'usdt', name: 'Other' })).toEqual({
      ok: false,
      issues: [{ message: 'Duplicate entry' }],
    });
  });

  it('rejects the code of a currency of the catalog', () => {
    const { cryptoCurrencies } = newServices();
    expect(cryptoCurrencies.create({ code: 'gel', name: 'Gelato' })).toEqual({
      ok: false,
      issues: [{ field: 'code', message: 'GEL code is taken by a regular currency' }],
    });
    const added = unwrap(cryptoCurrencies.create({ code: 'GELA', name: 'Gelato' }));
    expect(cryptoCurrencies.update(added.id, { code: 'EUR' })).toEqual({
      ok: false,
      issues: [{ field: 'code', message: 'EUR code is taken by a regular currency' }],
    });
  });

  it('takes no name, or a name of up to 100 characters; two crypto currencies can have one name', () => {
    const { cryptoCurrencies } = newServices();
    expect(unwrap(cryptoCurrencies.create({ code: 'SOL' })).name).toBeNull();
    expect(unwrap(cryptoCurrencies.create({ code: 'ETH', name: ' ' })).name).toBeNull();
    expect(cryptoCurrencies.create({ code: 'USDT', name: 'x'.repeat(101) })).toMatchObject({
      ok: false,
      issues: [{ field: 'name' }],
    });
    unwrap(cryptoCurrencies.create({ code: 'USDT', name: 'Dollar' }));
    expect(cryptoCurrencies.create({ code: 'USDC', name: 'Dollar' })).toMatchObject({ ok: true });
  });
});
