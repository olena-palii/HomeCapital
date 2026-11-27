import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('CryptoCurrencyService', () => {
  it('adds a crypto currency with its code in upper case and quantity 0', () => {
    const { cryptoCurrencies } = newServices();
    const added = unwrap(cryptoCurrencies.create({ code: ' usdt ', name: 'Tether' }));
    expect(added).toMatchObject({ code: 'USDT', name: 'Tether', quantity: 0, origin: 'manual' });
    expect(cryptoCurrencies.get(added.id)).toEqual(added);
  });

  it('changes the name and the code of a crypto currency', () => {
    const { cryptoCurrencies } = newServices();
    const added = unwrap(cryptoCurrencies.create({ code: 'USDT', name: 'Teter' }));
    expect(unwrap(cryptoCurrencies.update(added.id, { name: 'Tether' }))).toMatchObject({
      code: 'USDT',
      name: 'Tether',
    });
    expect(unwrap(cryptoCurrencies.update(added.id, { code: 'usdc' }))).toMatchObject({ code: 'USDC', name: 'Tether' });
    expect(cryptoCurrencies.update(999, { name: 'None' })).toMatchObject({ ok: false });
  });

  it('deletes one crypto currency and several', () => {
    const { cryptoCurrencies } = newServices();
    const [btc, eth, usdt] = ['BTC', 'ETH', 'USDT'].map((code) =>
      unwrap(cryptoCurrencies.create({ code, name: code })),
    );
    expect(cryptoCurrencies.delete(btc.id)).toMatchObject({ ok: true });
    expect(unwrap(cryptoCurrencies.batchDelete([eth.id, usdt.id]))).toMatchObject({ deleted: 2 });
    expect(cryptoCurrencies.list().total).toBe(0);
  });

  it('has no bulk update', () => {
    const { cryptoCurrencies } = newServices();
    unwrap(cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
    expect(cryptoCurrencies.batchUpdate({}, { name: 'Other' })).toEqual({
      ok: false,
      issues: [{ message: 'Batch update is not supported' }],
    });
    expect(cryptoCurrencies.describe().batchFields).toEqual([]);
  });
});
