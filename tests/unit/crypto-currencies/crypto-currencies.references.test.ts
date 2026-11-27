import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from './helpers';

const IN_USE = 'Crypto currencies with transfers cannot be deleted.';

describe('CryptoCurrencyService: a crypto currency with transfers', () => {
  it('is kept on delete, alone and among several', () => {
    const { services, btc, usdt, euro, spot, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [90, 'EUR'], to: spot, received: [100, 'USDT'] });
    expect(services.cryptoCurrencies.delete(usdt.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const result = unwrap(services.cryptoCurrencies.batchDelete([btc.id, usdt.id]));
    expect(result.deleted).toBe(1);
    expect(result.errors.map((error) => [error.row.code, error.message])).toEqual([['USDT', IN_USE]]);
    expect(services.cryptoCurrencies.list().items.map((crypto) => crypto.code)).toEqual(['USDT']);
  });

  it('lists its transfers among its related records, a transfer with it on both sides once', () => {
    const { services, btc, usdt, euro, spot, wallet, transfer } = cryptoSetup();
    expect(services.cryptoCurrencies.relations(usdt.id)).toEqual([]);
    transfer({ from: euro, sent: [90, 'EUR'], to: spot, received: [100, 'USDT'] });
    transfer({ from: spot, sent: [100, 'USDT'], to: wallet, received: [99, 'USDT'] });
    transfer({ from: wallet, sent: [99, 'USDT'], to: wallet, received: [0.001, 'BTC'] });
    expect(services.cryptoCurrencies.relations(usdt.id)).toEqual([{ table: 'transfers', count: 3, currencies: [] }]);
    expect(services.cryptoCurrencies.relations(btc.id)).toEqual([{ table: 'transfers', count: 1, currencies: [] }]);
  });

  it('keeps its code, and takes another name', () => {
    const { services, btc, usdt, euro, spot, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [90, 'EUR'], to: spot, received: [100, 'USDT'] });
    expect(services.cryptoCurrencies.update(usdt.id, { code: 'USDC' })).toEqual({
      ok: false,
      issues: [{ field: 'code', message: 'USDT has transfers' }],
    });
    expect(unwrap(services.cryptoCurrencies.update(usdt.id, { code: 'usdt', name: 'Tether USD' }))).toMatchObject({
      code: 'USDT',
      name: 'Tether USD',
    });
    expect(unwrap(services.cryptoCurrencies.update(btc.id, { code: 'WBTC' })).code).toBe('WBTC');
  });

  it('a listed crypto currency says how many transfers have it', () => {
    const { services, euro, spot, transfer } = cryptoSetup();
    transfer({ from: euro, sent: [90, 'EUR'], to: spot, received: [100, 'USDT'] });
    transfer({ from: spot, sent: [100, 'USDT'], to: euro, received: [95, 'EUR'] });
    expect(services.cryptoCurrencies.list().items.map((crypto) => [crypto.code, crypto.transfers])).toEqual([
      ['BTC', 0],
      ['USDT', 2],
    ]);
  });
});
