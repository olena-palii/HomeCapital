import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from './helpers';

describe('CryptoCurrencyService reasons', () => {
  it('with a year, a sort by quantity keeps the default order on ties: the stored order knows the quantity of every year only, so the rows are sorted in memory after a read in the default order', () => {
    const { services, trade } = cryptoSetup();
    unwrap(services.cryptoCurrencies.create({ code: 'ETH', name: 'Ether' }));
    trade('USDT', 'buy', 5, '2025-06-01');
    const sorted = (sortOrder: 'asc' | 'desc') =>
      services.cryptoCurrencies.list({ year: 2024, sortBy: 'quantity', sortOrder }).items.map((crypto) => crypto.code);
    expect(sorted('asc')).toEqual(['BTC', 'ETH', 'USDT']);
    expect(sorted('desc')).toEqual(['BTC', 'ETH', 'USDT']);
  });
});
