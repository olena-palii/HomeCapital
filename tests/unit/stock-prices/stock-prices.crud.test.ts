import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newPriceServices, addPrice } from './helpers';

describe('StockPriceService create and update', () => {
  it('creates a price and lists it with the ticker and the trading currency of its stock', () => {
    const services = newPriceServices();
    unwrap(services.stocks.create({ ticker: 'VT', currency: 'USD' }));

    const created = addPrice(services);

    expect(created).toMatchObject({ date: '2026-03-10', stock: 'VT', close: 116.3, origin: 'manual' });
    expect(services.stockPrices.list().items).toMatchObject([
      { id: created.id, date: '2026-03-10', stock: 'VT', close: 116.3, currency: 'USD', origin: 'manual' },
    ]);
    expect(services.stockPrices.get(created.id)).toMatchObject({ stock: 'VT', close: 116.3 });
  });

  it('lists a price of a stock without a trading currency with no currency', () => {
    const services = newPriceServices();
    addPrice(services);
    expect(services.stockPrices.list().items[0].currency).toBeNull();
  });

  it('rejects a close of zero or below and more than 6 decimals', () => {
    const services = newPriceServices();
    const create = (close: number) => services.stockPrices.create({ date: '2026-03-10', stock: 'VT', close });
    const positive = { ok: false, issues: [{ field: 'close', message: 'Close must be greater than 0' }] };
    expect([create(0), create(-1)]).toEqual([positive, positive]);
    expect(create(1.1234567)).toEqual({
      ok: false,
      issues: [{ field: 'close', message: 'Close must have 6 decimals or less' }],
    });
    expect(unwrap(create(1.123456)).close).toBe(1.123456);
  });

  it('rejects a date that is not a day and a future date', () => {
    const services = newPriceServices();
    const [impossible, future] = ['2026-02-30', '2026-03-16'].map((date) =>
      services.stockPrices.create({ date, stock: 'VT', close: 1 }),
    );
    expect(impossible.ok).toBe(false);
    expect(future).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Date cannot be in the future: 2026-03-16' }],
    });
    expect(services.stockPrices.list().total).toBe(0);
  });

  it('requires a stock', () => {
    const services = newPriceServices();
    expect(services.stockPrices.create({ date: '2026-03-10', close: 1 })).toEqual({
      ok: false,
      issues: [{ field: 'stock', message: 'Stock is required' }],
    });
  });

  it('points a ticker in another case at the stored stock, and adds a stock for a new ticker', () => {
    const services = newPriceServices();
    const vt = unwrap(services.stocks.create({ ticker: 'VT' }));

    expect(addPrice(services, { stock: ' vt ' }).stock_id).toBe(vt.id);
    expect(addPrice(services, { stock: 'bndx' }).stock).toBe('BNDX');
    expect(services.stocks.choices().map((s) => s.ticker)).toEqual(['BNDX', 'VT']);
  });

  it('adds no stock when the price fails to save', () => {
    const services = newPriceServices();
    expect(services.stockPrices.create({ date: '2026-03-10', stock: 'VT', close: 0 }).ok).toBe(false);
    expect(services.stocks.choices()).toEqual([]);
  });

  it('rejects a ticker in the wrong format', () => {
    const services = newPriceServices();
    expect(services.stockPrices.create({ date: '2026-03-10', stock: 'BRK B', close: 1 })).toEqual({
      ok: false,
      issues: [{ field: 'stock', message: 'Invalid stock: BRK B. Expected format: AAPL' }],
    });
  });

  it('a price added for a stock and day that has one replaces the stored price', () => {
    const services = newPriceServices();
    const first = addPrice(services);

    const second = addPrice(services, { close: 117 });

    expect(second.id).toBe(first.id);
    expect(services.stockPrices.list().items).toMatchObject([{ close: 117, origin: 'manual' }]);
  });

  it('a price edited by hand becomes entered', () => {
    const services = newPriceServices();
    services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-03-10', 'VT', '116.3'],
    ]);
    const [imported] = services.stockPrices.list().items;
    expect(imported.origin).toBe('imported');

    unwrap(services.stockPrices.update(imported.id, { close: 116.35 }));

    expect(services.stockPrices.get(imported.id)).toMatchObject({ close: 116.35, origin: 'manual' });
  });

  it('update moves a price to another stock by its ticker', () => {
    const services = newPriceServices();
    const price = addPrice(services);
    expect(unwrap(services.stockPrices.update(price.id, { stock: 'bndx' })).stock).toBe('BNDX');
  });
});

describe('StockPriceService batch', () => {
  it('rejects a bulk update', () => {
    const services = newPriceServices();
    const price = addPrice(services);
    expect(services.stockPrices.batchUpdate([price.id], { close: 1 })).toEqual({
      ok: false,
      issues: [{ message: 'Batch update is not supported' }],
    });
  });

  it('bulk delete returns the number deleted', () => {
    const services = newPriceServices();
    addPrice(services);
    addPrice(services, { date: '2026-03-11' });
    addPrice(services, { stock: 'BNDX' });

    expect(unwrap(services.stockPrices.batchDelete({ stock: ['VT'] }))).toMatchObject({ deleted: 2, failed: 0 });
    expect(services.stockPrices.list().items.map((p) => p.stock)).toEqual(['BNDX']);
  });
});
