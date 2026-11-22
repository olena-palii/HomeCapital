import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend } from './helpers';

const base = { date: '2026-03-10', stock: 'AAPL', original_amount: 10, original_currency: 'EUR' };

describe('DividendService broker', () => {
  it('is required', () => {
    const { dividends } = newDividendServices();
    expect(dividends.create({ ...base, broker: '' })).toMatchObject({
      ok: false,
      issues: [{ field: 'broker', message: 'Broker is required' }],
    });
  });

  it('stores ibkr as IBKR', () => {
    const services = newDividendServices();
    expect(addDividend(services, { broker: 'ibkr' }).broker).toBe('IBKR');
  });

  it('fails for an unknown broker with "Unknown broker: XYZ"', () => {
    const { dividends } = newDividendServices();
    expect(dividends.create({ ...base, broker: 'XYZ' })).toEqual({
      ok: false,
      issues: [{ field: 'broker', message: 'Unknown broker: XYZ' }],
    });
  });
});

describe('DividendService stock', () => {
  it('is required', () => {
    const { dividends } = newDividendServices();
    expect(dividends.create({ ...base, broker: 'IBKR', stock: '' })).toMatchObject({
      ok: false,
      issues: [{ field: 'stock', message: 'Stock is required' }],
    });
  });

  it.each([
    ['brk.b', 'BRK.B'],
    ['VOW3.DE', 'VOW3.DE'],
    ['RDS-A', 'RDS-A'],
    [' msft ', 'MSFT'],
  ])('stores %s as %s', (typed, stored) => {
    const services = newDividendServices();
    expect(addDividend(services, { stock: typed }).stock).toBe(stored);
  });

  it.each(['BRK B', 'TOOLONGX', 'A.B.C', 'AB.CDEFG'])(
    'fails for "%s" with "Invalid stock: %s. Expected format: AAPL"',
    (typed) => {
      const { dividends } = newDividendServices();
      expect(dividends.create({ ...base, broker: 'IBKR', stock: typed })).toEqual({
        ok: false,
        issues: [{ field: 'stock', message: `Invalid stock: ${typed}. Expected format: AAPL` }],
      });
    },
  );
});

describe('DividendService.options', () => {
  it('lists the stocks and brokers of every dividend A→Z, and no description', () => {
    const services = newDividendServices();
    addDividend(services, { stock: 'MSFT', date: '2025-01-01' });
    addDividend(services, { stock: 'AAPL', description: 'Q1' });
    addDividend(services, { stock: 'AAPL' });
    expect(services.dividends.options('stock')).toEqual(['AAPL', 'MSFT']);
    expect(services.dividends.options('broker')).toEqual(['IBKR']);
    expect(services.dividends.options('description')).toEqual([]);
  });
});

describe('DividendService filters, search, and batch update', () => {
  it('the stock filter limits dividends to the chosen stocks', () => {
    const services = newDividendServices();
    const aapl = addDividend(services, { stock: 'AAPL' });
    addDividend(services, { stock: 'MSFT' });
    const tsla = addDividend(services, { stock: 'TSLA' });
    const ids = services.dividends.list({ stock: ['AAPL', 'TSLA'] }).items.map((d) => d.id);
    expect(ids.sort()).toEqual([aapl.id, tsla.id].sort());
  });

  it('search finds a dividend by stock', () => {
    const services = newDividendServices();
    const aapl = addDividend(services, { stock: 'AAPL' });
    addDividend(services, { stock: 'MSFT' });
    expect(services.dividends.list({ search: 'aap' }).items.map((d) => d.id)).toEqual([aapl.id]);
  });

  it('batch update changes date, broker, stock, original currency, and description', () => {
    const services = newDividendServices();
    const a = addDividend(services);
    const untouched = addDividend(services, { stock: 'MSFT' });
    unwrap(
      services.dividends.batchUpdate([a.id], {
        date: '2026-02-01',
        broker: 'ibkr',
        stock: 'tsla',
        original_currency: 'USD',
        description: 'Moved',
      }),
    );
    expect(services.dividends.get(a.id)).toMatchObject({
      date: '2026-02-01',
      broker: 'IBKR',
      stock: 'TSLA',
      original_currency: 'USD',
      description: 'Moved',
    });
    expect(services.dividends.get(untouched.id)).toMatchObject({ stock: 'MSFT', original_currency: 'EUR' });
  });
});
