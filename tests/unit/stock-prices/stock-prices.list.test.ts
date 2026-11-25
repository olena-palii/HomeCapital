import { describe, it, expect } from 'vitest';
import { newPriceServices, addPrice } from './helpers';

function seeded() {
  const services = newPriceServices();
  addPrice(services, { date: '2026-03-10', stock: 'VT', close: 116.3 });
  addPrice(services, { date: '2026-03-11', stock: 'VT', close: 117 });
  addPrice(services, { date: '2026-03-11', stock: 'BNDX', close: 49.16 });
  services.stockPrices.import([
    ['date', 'stock', 'close'],
    ['2025-12-31', 'IAU', '35.5'],
  ]);
  return services;
}

const rows = (items: { date: string; stock: string | null }[]) => items.map((p) => `${p.date} ${p.stock}`);

describe('StockPriceService list', () => {
  it('lists by date, newest first, then by ticker, by default', () => {
    expect(rows(seeded().stockPrices.list().items)).toEqual([
      '2026-03-11 BNDX',
      '2026-03-11 VT',
      '2026-03-10 VT',
      '2025-12-31 IAU',
    ]);
  });

  it('sorts by stock and by close', () => {
    const services = seeded();
    expect(rows(services.stockPrices.list({ sortBy: 'stock', sortOrder: 'desc' }).items)[0]).toBe('2026-03-11 VT');
    expect(services.stockPrices.list({ sortBy: 'close', sortOrder: 'asc' }).items[0].close).toBe(35.5);
  });

  it('rejects a sort by a column the list does not have', () => {
    expect(() => seeded().stockPrices.list({ sortBy: 'nope' as never })).toThrow(/Cannot sort by "nope"/);
  });

  it('filters by date range, stock, and origin', () => {
    const services = seeded();
    expect(services.stockPrices.list({ date_from: '2026-01-01', date_to: '2026-03-10' }).total).toBe(1);
    expect(rows(services.stockPrices.list({ stock: ['vt', 'IAU'] }).items)).toEqual([
      '2026-03-11 VT',
      '2026-03-10 VT',
      '2025-12-31 IAU',
    ]);
    expect(services.stockPrices.list({ stock: ['NONE'] }).total).toBe(0);
    expect(rows(services.stockPrices.list({ origin: ['imported'] }).items)).toEqual(['2025-12-31 IAU']);
    expect(services.stockPrices.list({ origin: ['manual', 'imported'] }).total).toBe(4);
    expect(services.stockPrices.list({ origin: ['nope' as never] }).total).toBe(4);
  });

  it('searches the date and the ticker', () => {
    const services = seeded();
    expect(services.stockPrices.list({ search: '2026-03-11' }).total).toBe(2);
    expect(rows(services.stockPrices.list({ search: 'bnd' }).items)).toEqual(['2026-03-11 BNDX']);
    expect(services.stockPrices.list({ search: 'zzz' }).total).toBe(0);
  });

  it('options gives the stocks of the stored prices', () => {
    const services = seeded();
    services.stocks.create({ ticker: 'AAPL' });
    expect(services.stockPrices.options('stock')).toEqual(['BNDX', 'IAU', 'VT']);
    expect(services.stockPrices.options('close')).toEqual([]);
  });
});
