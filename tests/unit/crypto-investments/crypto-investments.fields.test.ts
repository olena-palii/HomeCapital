import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newCryptoServices, binanceId } from './helpers';

describe('CryptoInvestmentService fields', () => {
  it('takes a quantity and a price with up to 8 decimals', () => {
    const services = newCryptoServices();
    const base = {
      date: '2026-03-10',
      exchange_id: binanceId(services),
      asset: 'USDT',
      operation: 'buy',
      quantity: 0.00000001,
      price: 0.12345678,
      original_currency: 'EUR',
    };
    expect(unwrap(services.cryptoInvestments.create(base))).toMatchObject({ quantity: 0.00000001, price: 0.12345678 });
    expect(services.cryptoInvestments.create({ ...base, quantity: 1.000000001 })).toMatchObject({
      ok: false,
      issues: [{ field: 'quantity', message: 'Quantity must have 8 decimals or less' }],
    });
    expect(services.cryptoInvestments.create({ ...base, price: 0.123456789 })).toMatchObject({
      ok: false,
      issues: [{ field: 'price', message: 'Price must have 8 decimals or less' }],
    });
  });

  it('rejects an institution that is not a crypto exchange, in a write and in a batch update', () => {
    const services = newCryptoServices();
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const input = {
      date: '2026-03-10',
      exchange_id: bank.id,
      asset: 'USDT',
      operation: 'buy',
      quantity: 1,
      price: 1,
      original_currency: 'EUR',
    };
    const issue = { field: 'exchange_id', message: 'Exchange must be a crypto exchange' };
    expect(services.cryptoInvestments.create(input)).toMatchObject({ ok: false, issues: [issue] });
    expect(services.cryptoInvestments.batchUpdate({}, { exchange_id: bank.id })).toMatchObject({
      ok: false,
      issues: [issue],
    });
  });
});
