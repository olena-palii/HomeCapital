import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend, institutionId } from './helpers';

const tickers = (services: ReturnType<typeof newDividendServices>) => services.stocks.choices().map((s) => s.ticker);

describe('DividendService stock of the catalog', () => {
  it('a dividend written with the ticker vt points at the stored stock VT, and its list row carries the ticker', () => {
    const services = newDividendServices();
    const vt = unwrap(services.stocks.create({ ticker: 'VT', asset_class: 'equities' }));

    const dividend = addDividend(services, { stock: ' vt ' });

    expect(dividend).toMatchObject({ stock_id: vt.id, stock: 'VT' });
    expect(services.dividends.list().items[0]).toMatchObject({ stock_id: vt.id, stock: 'VT' });
    expect(services.dividends.list({ currency: 'EUR' }).items[0]).toMatchObject({ stock_id: vt.id, stock: 'VT' });
    expect(tickers(services)).toEqual(['VT']);
  });

  it('a dividend that names a ticker no stock has adds the stock, without an asset class and a currency', () => {
    const services = newDividendServices();
    const dividend = addDividend(services, { stock: 'aapl' });

    expect(
      services.stocks.choices().map(({ id, ticker, asset_class, currency }) => [id, ticker, asset_class, currency]),
    ).toEqual([[dividend.stock_id, 'AAPL', null, null]]);

    const edited = unwrap(services.dividends.update(dividend.id, { stock: 'msft' }));
    expect(edited.stock).toBe('MSFT');
    expect(tickers(services)).toEqual(['AAPL', 'MSFT']);
  });

  it('a dividend that fails to save adds no stock', () => {
    const services = newDividendServices();
    const broker_id = institutionId(services);
    const input = { date: '2026-03-10', broker_id, original_amount: 10, original_currency: 'EUR' };

    expect(services.dividends.create({ ...input, stock: 'AAPL', original_currency: 'XXX' }).ok).toBe(false);
    expect(services.dividends.create({ ...input, stock: 'BRK B' }).ok).toBe(false);
    const stored = addDividend(services, { stock: 'VT' });
    expect(services.dividends.update(stored.id, { stock: 'MSFT', original_currency: 'XXX' }).ok).toBe(false);

    expect(tickers(services)).toEqual(['VT']);
  });

  it('an import reads the stock from a column mapped to it, such as Symbol', () => {
    const services = newDividendServices();

    const result = services.dividends.import(
      [
        ['Date', 'Symbol', 'Amount', 'Ccy', 'Broker'],
        ['2026-03-10', 'vt', '10', 'EUR', 'IBKR'],
      ],
      {
        columns: {
          Date: 'date',
          Symbol: 'stock',
          Amount: 'original_amount',
          Ccy: 'original_currency',
          Broker: 'broker_id',
        },
      },
    );

    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.dividends.list().items[0].stock).toBe('VT');
  });

  it('an import row with a new ticker adds the stock, and two rows with one new ticker add it once', () => {
    const services = newDividendServices();
    unwrap(services.stocks.create({ ticker: 'VT' }));

    const result = services.dividends.import([
      ['date', 'broker', 'stock', 'original_amount', 'original_currency'],
      ['2026-03-10', 'IBKR', 'aapl', '10', 'EUR'],
      ['2026-03-11', 'IBKR', 'AAPL', '11', 'EUR'],
      ['2026-03-12', 'IBKR', 'vt', '12', 'EUR'],
      ['2026-03-13', 'IBKR', 'BRK B', '13', 'EUR'],
    ]);

    expect([result.imported, result.failed]).toEqual([3, 1]);
    expect(result.failedRows[1]).toContain('Invalid stock: BRK B. Expected format: AAPL');
    expect(result.created).toEqual({ stock: 1 });
    expect(tickers(services)).toEqual(['AAPL', 'VT']);
    expect(services.dividends.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((d) => d.stock)).toEqual([
      'AAPL',
      'AAPL',
      'VT',
    ]);
  });

  it('two imported dividends that differ only in the case of the ticker are duplicates', () => {
    const services = newDividendServices();
    addDividend(services, { stock: 'AAPL' });

    const result = services.dividends.import([
      ['date', 'broker', 'stock', 'original_amount', 'original_currency'],
      ['2026-03-10', 'IBKR', 'aapl', '10', 'EUR'],
    ]);

    expect([result.imported, result.duplicates]).toEqual([0, 1]);
  });

  it('batch update sets one stock on many dividends by ticker, and lists sort by the ticker', () => {
    const services = newDividendServices();
    const a = addDividend(services, { stock: 'MSFT' });
    const b = addDividend(services, { stock: 'AAPL' });
    const c = addDividend(services, { stock: 'TSLA' });
    const sorted = (currency?: string) =>
      services.dividends.list({ sortBy: 'stock' as never, sortOrder: 'asc', currency }).items.map((d) => d.stock);
    expect(sorted()).toEqual(['AAPL', 'MSFT', 'TSLA']);
    expect(sorted('EUR')).toEqual(['AAPL', 'MSFT', 'TSLA']);

    unwrap(services.dividends.batchUpdate([a.id, b.id], { stock: 'vt' }));

    expect([a, b, c].map((d) => services.dividends.get(d.id)?.stock)).toEqual(['VT', 'VT', 'TSLA']);
    expect(unwrap(services.dividends.batchValues([a.id, b.id]))).toMatchObject({ stock: 'VT' });
    expect(unwrap(services.dividends.batchValues([a.id, c.id]))).toMatchObject({ stock: null });
  });
});
