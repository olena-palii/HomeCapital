import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from './helpers';

const IN_USE = 'Crypto currencies with crypto investments cannot be deleted.';

describe('CryptoCurrencyService: a crypto currency with crypto investments', () => {
  it('is kept on delete, alone and among several', () => {
    const { services, btc, usdt, trade } = cryptoSetup();
    trade('USDT', 'buy', 100);
    expect(services.cryptoCurrencies.delete(usdt.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const result = unwrap(services.cryptoCurrencies.batchDelete([btc.id, usdt.id]));
    expect(result.deleted).toBe(1);
    expect(result.errors.map((error) => [error.row.code, error.message])).toEqual([['USDT', IN_USE]]);
    expect(services.cryptoCurrencies.list().items.map((crypto) => crypto.code)).toEqual(['USDT']);
  });

  it('lists its crypto investments among its related records', () => {
    const { services, usdt, trade } = cryptoSetup();
    expect(services.cryptoCurrencies.relations(usdt.id)).toEqual([]);
    trade('USDT', 'buy', 100);
    trade('USDT', 'sell', 100, '2026-03-11');
    expect(services.cryptoCurrencies.relations(usdt.id)).toMatchObject([{ table: 'crypto_investments', count: 2 }]);
  });

  it('keeps its code, and takes another name', () => {
    const { services, btc, usdt, trade } = cryptoSetup();
    trade('USDT', 'buy', 100);
    expect(services.cryptoCurrencies.update(usdt.id, { code: 'USDC' })).toEqual({
      ok: false,
      issues: [{ field: 'code', message: 'USDT has crypto investments' }],
    });
    expect(unwrap(services.cryptoCurrencies.update(usdt.id, { code: 'usdt', name: 'Tether USD' }))).toMatchObject({
      code: 'USDT',
      name: 'Tether USD',
    });
    expect(unwrap(services.cryptoCurrencies.update(btc.id, { code: 'WBTC' })).code).toBe('WBTC');
  });

  it('a listed crypto currency says how many crypto investments have it', () => {
    const { services, trade } = cryptoSetup();
    trade('USDT', 'buy', 100);
    trade('USDT', 'sell', 100);
    expect(services.cryptoCurrencies.list().items.map((crypto) => [crypto.code, crypto.crypto_investments])).toEqual([
      ['BTC', 0],
      ['USDT', 2],
    ]);
  });
});
