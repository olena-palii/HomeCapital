import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newPriceServices, addPrice } from './helpers';

const COLUMNS = ['date', 'stock', 'close', 'currency', 'origin'] as const;

describe('StockPriceService export', () => {
  it('writes the date, the ticker, the close, the trading currency, and the source by its name', () => {
    const services = newPriceServices();
    unwrap(services.stocks.create({ ticker: 'VT', currency: 'USD' }));
    addPrice(services);
    services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-03-09', 'BNDX', '49.16'],
    ]);

    expect(unwrap(services.stockPrices.export({}, [...COLUMNS]))).toEqual([
      [...COLUMNS],
      ['2026-03-10', 'VT', '116.3', 'USD', 'Entered'],
      ['2026-03-09', 'BNDX', '49.16', '', 'Imported'],
    ]);
  });

  it('rejects an unknown column', () => {
    const services = newPriceServices();
    expect(services.stockPrices.export({}, ['stock_id'])).toEqual({
      ok: false,
      issues: [{ message: 'Unknown export column: stock_id' }],
    });
  });
});

describe('StockPriceService import', () => {
  it('reads the date, the stock, and the close, marks the prices imported, and adds a new stock once', () => {
    const services = newPriceServices();
    unwrap(services.stocks.create({ ticker: 'VT' }));

    const result = services.stockPrices.import([
      ['date', 'stock', 'close', 'currency'],
      ['2026-03-10', 'vt', '116.3', 'USD'],
      ['2026-03-10', 'BNDX', '49.16', 'USD'],
      ['2026-03-11', 'bndx', '49.2', 'USD'],
    ]);

    expect([result.imported, result.updated, result.failed]).toEqual([3, 0, 0]);
    expect(result.created).toEqual({ stock: 1 });
    expect(services.stockPrices.list({ sortBy: 'close', sortOrder: 'asc' }).items).toMatchObject([
      { date: '2026-03-10', stock: 'BNDX', close: 49.16, origin: 'imported' },
      { date: '2026-03-11', stock: 'BNDX', close: 49.2, origin: 'imported' },
      { date: '2026-03-10', stock: 'VT', close: 116.3, origin: 'imported' },
    ]);
  });

  it('reads a file whose stock column is mapped from another name', () => {
    const services = newPriceServices();
    const result = services.stockPrices.import(
      [
        ['Date', 'Symbol', 'Close'],
        ['2026-03-10', 'VT', '116.3'],
      ],
      { columns: { Date: 'date', Symbol: 'stock', Close: 'close' } },
    );
    expect([result.imported, result.failed]).toEqual([1, 0]);
  });

  it('a row that differs from the stored price replaces it, and an equal row is a duplicate', () => {
    const services = newPriceServices();
    addPrice(services, { date: '2026-03-10', close: 116.3 });
    addPrice(services, { date: '2026-03-11', close: 117 });

    const result = services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-03-10', 'VT', '116.35'],
      ['2026-03-11', 'VT', '117'],
    ]);

    expect([result.imported, result.updated, result.duplicates]).toEqual([0, 1, 1]);
    expect(result.duplicateRows).toEqual([
      ['date', 'stock', 'close'],
      ['2026-03-11', 'VT', '117'],
    ]);
    expect(services.stockPrices.list({ sortBy: 'date', sortOrder: 'asc' }).items).toMatchObject([
      { close: 116.35, origin: 'imported' },
      { close: 117, origin: 'manual' },
    ]);
  });

  it('a row with a bad date, a bad close, or a ticker in the wrong format is not imported', () => {
    const services = newPriceServices();
    const result = services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-02-30', 'VT', '1'],
      ['2026-03-10', 'VT', '0'],
      ['2026-03-10', 'BRK B', '1'],
      ['2026-03-10', 'VT', '116.3'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 3]);
    expect(result.failedRows[2].slice(-1)).toEqual(['Close must be greater than 0']);
    expect(result.failedRows[3].slice(-1)).toEqual(['Invalid stock: BRK B. Expected format: AAPL']);
  });

  it('an exported file imports back as is', () => {
    const services = newPriceServices();
    addPrice(services);
    addPrice(services, { stock: 'BNDX', close: 49.16 });
    const file = unwrap(services.stockPrices.export({}, [...COLUMNS]));

    const again = newPriceServices();
    const result = again.stockPrices.import(file);

    expect([result.imported, result.failed]).toEqual([2, 0]);
    expect(unwrap(again.stockPrices.export({}, ['date', 'stock', 'close']))).toEqual(
      unwrap(services.stockPrices.export({}, ['date', 'stock', 'close'])),
    );
  });
});
