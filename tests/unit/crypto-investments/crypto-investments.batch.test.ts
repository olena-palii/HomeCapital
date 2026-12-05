import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newCryptoServices, addCryptoInvestment } from './helpers';

describe('CryptoInvestmentService.batchUpdate', () => {
  it('changes the exchange of the selected crypto investments, and does not change the quantity', () => {
    const services = newCryptoServices();
    const kraken = unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' }));
    const first = addCryptoInvestment(services);
    addCryptoInvestment(services, { date: '2026-03-11' });

    expect(unwrap(services.cryptoInvestments.batchUpdate([first.id], { exchange_id: kraken.id })).updated).toBe(1);
    expect(services.cryptoInvestments.get(first.id)?.exchange_id).toBe(kraken.id);
    expect(services.cryptoInvestments.batchUpdate([first.id], { quantity: 1 })).toMatchObject({
      ok: false,
      issues: [{ message: 'Batch update is not supported for quantity field' }],
    });
  });
});
