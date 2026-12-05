import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newCryptoServices, addCryptoInvestment } from './helpers';

describe('CryptoInvestmentService', () => {
  it('creates a buy of 1,000 USDT at Binance and returns it with its asset and its proceeds', () => {
    const services = newCryptoServices();

    const created = addCryptoInvestment(services, { quantity: 1000.12345678, price: 0.92 });

    expect(created).toMatchObject({
      asset: 'USDT',
      operation: 'buy',
      quantity: 1000.12345678,
      price: 0.92,
      original_amount: 920.11,
      original_currency: 'EUR',
    });
    expect(services.cryptoInvestments.get(created.id)).toMatchObject({ asset: 'USDT', original_amount: 920.11 });
  });

  it('computes the proceeds again from a new quantity or price and the kept one, ignoring the amount sent', () => {
    const services = newCryptoServices();
    const created = addCryptoInvestment(services, { original_amount: 5 });
    expect(created.original_amount).toBe(920);

    expect(
      unwrap(services.cryptoInvestments.update(created.id, { quantity: 500, original_amount: 5 })).original_amount,
    ).toBe(460);
    expect(unwrap(services.cryptoInvestments.update(created.id, { price: 1 })).original_amount).toBe(500);
    expect(unwrap(services.cryptoInvestments.update(created.id, { description: 'Top up' })).original_amount).toBe(500);
  });
});
