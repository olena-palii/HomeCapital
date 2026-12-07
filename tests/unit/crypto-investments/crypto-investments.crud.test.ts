import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newCryptoServices, addCryptoInvestment } from './helpers';

describe('CryptoInvestmentService', () => {
  it('a crypto investment keeps its amount and answers the price with eight decimals', () => {
    const services = newCryptoServices();

    const created = addCryptoInvestment(services, { quantity: 0.003, original_amount: 100, price: 5 });
    const updated = unwrap(services.cryptoInvestments.update(created.id, { quantity: 0.007, price: 9 }));

    expect(created).toMatchObject({ asset: 'USDT', quantity: 0.003, original_amount: 100, price: 33333.33333333 });
    expect(updated).toMatchObject({ quantity: 0.007, original_amount: 100, price: 14285.71428571 });
    expect(services.cryptoInvestments.get(created.id)).toMatchObject({ original_amount: 100, price: 14285.71428571 });
    expect(services.cryptoInvestments.list().items[0]).toMatchObject({ price: 14285.71428571 });
  });
});
