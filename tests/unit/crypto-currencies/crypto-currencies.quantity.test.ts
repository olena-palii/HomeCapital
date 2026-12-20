import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from './helpers';

describe('CryptoCurrencyService: quantity', () => {
  it('is what the crypto investments bought less what they sold, in every year', () => {
    const { services, quantities, trade } = cryptoSetup();
    expect(quantities()).toEqual({ BTC: 0, USDT: 0 });
    trade('USDT', 'buy', 1000, '2025-06-01');
    trade('USDT', 'buy', 80.5);
    expect(quantities()).toEqual({ BTC: 0, USDT: 1080.5 });
    const swapOf970UsdtForBtcAsASaleAndABuy = () => {
      trade('USDT', 'sell', 970);
      trade('BTC', 'buy', 0.01);
    };
    swapOf970UsdtForBtcAsASaleAndABuy();
    expect(quantities()).toEqual({ BTC: 0.01, USDT: 110.5 });
    expect(services.cryptoCurrencies.list({ sortBy: 'quantity', sortOrder: 'desc' }).items.map((c) => c.code)).toEqual([
      'USDT',
      'BTC',
    ]);
  });

  it('with a year, is what was held at the end of that year', () => {
    const { quantities, trade } = cryptoSetup();
    trade('USDT', 'buy', 1000, '2024-06-01');
    trade('USDT', 'sell', 970, '2025-12-31');
    trade('BTC', 'buy', 0.01, '2025-12-31');
    trade('USDT', 'sell', 30, '2026-01-01');
    expect(quantities(2023)).toEqual({ BTC: 0, USDT: 0 });
    expect(quantities(2024)).toEqual({ BTC: 0, USDT: 1000 });
    expect(quantities(2025)).toEqual({ BTC: 0.01, USDT: 30 });
    expect(quantities(2026)).toEqual({ BTC: 0.01, USDT: 0 });
    expect(quantities()).toEqual({ BTC: 0.01, USDT: 0 });
  });

  it('with a year, sorts and pages by the quantity of that year', () => {
    const { services, trade } = cryptoSetup();
    trade('USDT', 'buy', 1000, '2024-06-01');
    trade('USDT', 'sell', 1000, '2025-06-01');
    trade('BTC', 'buy', 0.01, '2025-06-01');
    const sorted = (year: number, page = 1, size = 20) =>
      services.cryptoCurrencies
        .list({ year, sortBy: 'quantity', sortOrder: 'desc', page, size })
        .items.map((crypto) => crypto.code);
    expect(sorted(2024)).toEqual(['USDT', 'BTC']);
    expect(sorted(2025)).toEqual(['BTC', 'USDT']);
    expect(sorted(2024, 2, 1)).toEqual(['BTC']);
    expect(services.cryptoCurrencies.list({ year: 2024, page: 2, size: 1 })).toMatchObject({ total: 2, totalPages: 2 });
  });

  it('with a year, exports the quantity of that year, in its order', () => {
    const { services, trade } = cryptoSetup();
    trade('USDT', 'buy', 1000, '2024-06-01');
    trade('USDT', 'sell', 1000, '2025-06-01');
    trade('BTC', 'buy', 0.01, '2025-06-01');
    const exported = (selection: object) =>
      unwrap(services.cryptoCurrencies.export(selection as never, ['code', 'quantity'])).slice(1);
    expect(exported({ year: 2024 })).toEqual([
      ['BTC', '0'],
      ['USDT', '1000'],
    ]);
    expect(exported({ year: 2024, sortBy: 'quantity', sortOrder: 'desc' })).toEqual([
      ['USDT', '1000'],
      ['BTC', '0'],
    ]);
    expect(exported({})).toEqual([
      ['BTC', '0.01'],
      ['USDT', '0'],
    ]);
  });

  it('goes below zero when more was sold than bought', () => {
    const { quantities, trade } = cryptoSetup();
    trade('USDT', 'sell', 50);
    expect(quantities()).toEqual({ BTC: 0, USDT: -50 });
  });

  it('follows a change and a deletion of a crypto investment', () => {
    const { services, quantities, trade } = cryptoSetup();
    const bought = trade('USDT', 'buy', 100);
    unwrap(services.cryptoInvestments.update(bought.id, { quantity: 99.12345678 }));
    expect(quantities()).toEqual({ BTC: 0, USDT: 99.12345678 });
    unwrap(services.cryptoInvestments.delete(bought.id));
    expect(quantities()).toEqual({ BTC: 0, USDT: 0 });
  });
});
