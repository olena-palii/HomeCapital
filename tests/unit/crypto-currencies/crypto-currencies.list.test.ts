import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

function setup() {
  const services = newServices();
  for (const [code, name] of [
    ['USDT', 'Tether'],
    ['BTC', 'Bitcoin'],
    ['ETH', 'Ethereum'],
  ])
    unwrap(services.cryptoCurrencies.create({ code, name }));
  return services;
}

const codes = (result: { items: { code: string }[] }) => result.items.map((item) => item.code);

describe('CryptoCurrencyService.list', () => {
  it('lists by code A to Z by default', () => {
    const { cryptoCurrencies } = setup();
    expect(codes(cryptoCurrencies.list())).toEqual(['BTC', 'ETH', 'USDT']);
  });

  it('sorts by code, by name, and by quantity', () => {
    const { cryptoCurrencies } = setup();
    expect(codes(cryptoCurrencies.list({ sortBy: 'code', sortOrder: 'desc' }))).toEqual(['USDT', 'ETH', 'BTC']);
    expect(codes(cryptoCurrencies.list({ sortBy: 'name', sortOrder: 'desc' }))).toEqual(['USDT', 'ETH', 'BTC']);
    const tiedAtZeroWithoutTransfersSoInTheDefaultOrder = cryptoCurrencies.list({
      sortBy: 'quantity',
      sortOrder: 'desc',
    });
    expect(codes(tiedAtZeroWithoutTransfersSoInTheDefaultOrder)).toEqual(['BTC', 'ETH', 'USDT']);
  });

  it('searches the code and the name, ignoring case', () => {
    const { cryptoCurrencies } = setup();
    expect(codes(cryptoCurrencies.list({ search: 'eth' }))).toEqual(['ETH', 'USDT']);
    expect(codes(cryptoCurrencies.list({ search: 'bitc' }))).toEqual(['BTC']);
  });
});
