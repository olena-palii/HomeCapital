import { describe, it, expect } from 'vitest';
import { newCryptoServices, addCryptoInvestment, binanceId } from './helpers';

const codes = (services: ReturnType<typeof newCryptoServices>) =>
  services.cryptoCurrencies.list().items.map((crypto) => [crypto.code, crypto.name]);

describe('CryptoInvestmentService asset', () => {
  it('a code no crypto currency has adds the crypto currency without a name', () => {
    const services = newCryptoServices();

    const created = addCryptoInvestment(services, { asset: ' sol ' });

    expect(created.asset).toBe('SOL');
    expect(codes(services)).toEqual([
      ['SOL', null],
      ['USDT', 'Tether'],
    ]);
  });

  it('a crypto investment that fails to save adds no crypto currency', () => {
    const services = newCryptoServices();

    const result = services.cryptoInvestments.create({
      date: '2026-03-10',
      exchange_id: binanceId(services),
      asset: 'SOL',
      operation: 'buy',
      quantity: 0,
      original_amount: 1,
      original_currency: 'EUR',
    });

    expect(result.ok).toBe(false);
    expect(codes(services)).toEqual([['USDT', 'Tether']]);
  });

  it('finds the asset by its code in any case', () => {
    const services = newCryptoServices();
    const usdt = services.cryptoCurrencies.list().items[0];

    expect(addCryptoInvestment(services, { asset: 'usdt' }).asset_id).toBe(usdt.id);
    expect(codes(services)).toHaveLength(1);
  });

  it('rejects the code of a currency of the catalog, and a missing or malformed asset', () => {
    const services = newCryptoServices();
    const create = (asset: unknown) =>
      services.cryptoInvestments.create({
        date: '2026-03-10',
        exchange_id: binanceId(services),
        asset,
        operation: 'buy',
        quantity: 1,
        original_amount: 1,
        original_currency: 'EUR',
      });

    expect(create('gel')).toMatchObject({
      ok: false,
      issues: [{ field: 'asset', message: 'GEL code is taken by a regular currency' }],
    });
    expect(create(undefined)).toMatchObject({ ok: false, issues: [{ field: 'asset', message: 'Asset is required' }] });
    expect(create('US-DT')).toMatchObject({
      ok: false,
      issues: [{ field: 'asset', message: 'Invalid asset: US-DT. Expected format: USDT' }],
    });
  });
});
