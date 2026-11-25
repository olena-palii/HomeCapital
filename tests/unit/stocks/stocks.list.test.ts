import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

/** Services with VT (equities, USD), BNDX (bonds, EUR), GLD (commodities), and AAPL without an asset class. */
function setup() {
  const services = newServices();
  unwrap(services.stocks.create({ ticker: 'VT', asset_class: 'equities', currency: 'USD' }));
  unwrap(services.stocks.create({ ticker: 'BNDX', asset_class: 'bonds', currency: 'EUR' }));
  unwrap(services.stocks.create({ ticker: 'GLD', asset_class: 'commodities' }));
  unwrap(services.stocks.create({ ticker: 'AAPL' }));
  return services;
}

describe('StockService.list', () => {
  it('lists A→Z by ticker by default, sorts by asset class and currency, filters by asset classes, and searches the ticker', () => {
    const { stocks } = setup();
    const tickers = (options: Parameters<typeof stocks.list>[0]) => stocks.list(options).items.map((s) => s.ticker);

    expect(tickers({})).toEqual(['AAPL', 'BNDX', 'GLD', 'VT']);
    expect(tickers({ sortBy: 'ticker', sortOrder: 'desc' })).toEqual(['VT', 'GLD', 'BNDX', 'AAPL']);
    expect(tickers({ sortBy: 'asset_class', sortOrder: 'desc' })).toEqual(['VT', 'GLD', 'BNDX', 'AAPL']);
    expect(tickers({ sortBy: 'currency', sortOrder: 'desc' })).toEqual(['VT', 'BNDX', 'AAPL', 'GLD']);
    expect(tickers({ asset_class: ['bonds', 'equities'] })).toEqual(['BNDX', 'VT']);
    expect(tickers({ asset_class: [] })).toEqual(['AAPL', 'BNDX', 'GLD', 'VT']);
    expect(tickers({ search: 'nd' })).toEqual(['BNDX']);
  });
});

describe('StockService lookups', () => {
  it('choices gives every stock A→Z by ticker; findByTicker ignores case and spaces', () => {
    const { stocks } = setup();
    expect(stocks.choices().map((s) => s.ticker)).toEqual(['AAPL', 'BNDX', 'GLD', 'VT']);
    expect(stocks.findByTicker(' bndx ')?.asset_class).toBe('bonds');
    expect(stocks.findByTicker('MSFT')).toBeNull();
  });
});
