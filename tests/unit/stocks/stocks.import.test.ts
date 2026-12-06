import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('StockService.export', () => {
  it('writes ticker and currency as stored, the asset class with a capital first letter, and empty cells for none', () => {
    const { stocks } = newServices();
    unwrap(stocks.create({ ticker: 'VT', asset_class: 'equities', currency: 'USD' }));
    unwrap(stocks.create({ ticker: 'BNDX' }));

    expect(unwrap(stocks.export({}, ['ticker', 'asset_class', 'currency']))).toEqual([
      ['ticker', 'asset_class', 'currency'],
      ['BNDX', '', ''],
      ['VT', 'Equities', 'USD'],
    ]);
  });
});

describe('StockService.import', () => {
  it('reads the ticker and the asset class ignoring case; a stored or repeated ticker is a duplicate', () => {
    const { stocks } = newServices();
    unwrap(stocks.create({ ticker: 'VT' }));

    const result = stocks.import([
      ['ticker', 'asset_class', 'currency'],
      ['bndx', 'BONDS', 'eur'],
      ['vt', 'equities', 'USD'],
      ['GLD', '', ''],
      ['gld', 'commodities', ''],
      ['BRK B', '', ''],
      ['VNQ', 'houses', ''],
    ]);

    expect([result.imported, result.duplicates, result.failed]).toEqual([2, 2, 2]);
    expect(result.failedRows).toEqual([
      ['ticker', 'asset_class', 'currency', 'Error'],
      ['BRK B', '', '', 'Invalid ticker: BRK B. Expected format: AAPL'],
      ['VNQ', 'houses', '', 'Invalid asset_class: houses. Expected format: bonds | reit | commodities | equities'],
    ]);
    expect(stocks.list().items.map(({ ticker, asset_class, currency }) => [ticker, asset_class, currency])).toEqual([
      ['BNDX', 'bonds', 'EUR'],
      ['GLD', null, null],
      ['VT', null, null],
    ]);
  });

  it('an exported file imports back as is, with the description and the sync symbol', () => {
    const columns = ['ticker', 'asset_class', 'currency', 'description', 'sync_symbol'] as const;
    const source = newServices().stocks;
    unwrap(source.create({ ticker: 'VT', asset_class: 'equities', currency: 'USD', description: 'World, all caps' }));
    unwrap(source.create({ ticker: 'O', asset_class: 'reit' }));
    unwrap(source.create({ ticker: 'WEBN', sync_symbol: 'WEBN.DE' }));
    const file = unwrap(source.export({}, [...columns]));
    expect(file).toEqual([
      ['ticker', 'asset_class', 'currency', 'description', 'sync_symbol'],
      ['O', 'Reit', '', '', ''],
      ['VT', 'Equities', 'USD', 'World, all caps', ''],
      ['WEBN', '', '', '', 'WEBN.DE'],
    ]);

    const target = newServices().stocks;
    expect(target.import(file).imported).toBe(3);
    expect(target.findByTicker('VT')?.sync_symbol).toBeNull();
    expect(unwrap(target.export({}, [...columns]))).toEqual(file);
  });
});
