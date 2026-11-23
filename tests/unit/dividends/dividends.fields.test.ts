import { describe, it, expect } from 'vitest';
import type { DividendField } from '@services';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend, institutionId } from './helpers';

const base = { date: '2026-03-10', stock: 'AAPL', original_amount: 10, original_currency: 'EUR' };

/** An import file of dividends of 2026-03-10 of 10 EUR for AAPL, one per broker cell. */
const importOf = (...brokers: string[]) => [
  ['date', 'broker', 'stock', 'original_amount', 'original_currency'],
  ...brokers.map((broker) => ['2026-03-10', broker, 'AAPL', '10', 'EUR']),
];

describe('DividendService broker', () => {
  it('is the id of an institution of kind broker; a bank fails with "Broker must be a broker"', () => {
    const services = newDividendServices();
    const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const ibkr = institutionId(services);
    expect(addDividend(services, { broker_id: ibkr }).broker_id).toBe(ibkr);
    expect(services.dividends.create({ ...base, broker_id: mono.id })).toEqual({
      ok: false,
      issues: [{ field: 'broker_id', message: 'Broker must be a broker' }],
    });
    expect(services.dividends.import(importOf('Monobank')).failedRows[1]).toContain('Broker must be a broker');
  });

  it('import finds the broker by code or name ignoring case; an unknown one fails with "Unknown broker: XYZ"', () => {
    const services = newDividendServices();
    const result = services.dividends.import(importOf('ibkr', 'Interactive Brokers', 'XYZ'));
    expect([result.imported, result.failed]).toEqual([2, 1]);
    expect(result.failedRows[1]).toContain('Unknown broker: XYZ');
    const ibkr = institutionId(services);
    expect(services.dividends.list().items.map((d) => d.broker_id)).toEqual([ibkr, ibkr]);
  });

  it('export writes the code of the broker', () => {
    const services = newDividendServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    addDividend(services, { stock: 'AAPL' });
    addDividend(services, { stock: 'MSFT', broker_id: xtb.id });
    expect(unwrap(services.dividends.export({ sortBy: 'stock' }, ['broker', 'stock'] as DividendField[]))).toEqual([
      ['broker', 'stock'],
      ['IBKR', 'AAPL'],
      ['XTB', 'MSFT'],
    ]);
  });
});

describe('DividendService stock', () => {
  it('is required', () => {
    const services = newDividendServices();
    expect(services.dividends.create({ ...base, broker_id: institutionId(services), stock: '' })).toMatchObject({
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
      const services = newDividendServices();
      expect(services.dividends.create({ ...base, broker_id: institutionId(services), stock: typed })).toEqual({
        ok: false,
        issues: [{ field: 'stock', message: `Invalid stock: ${typed}. Expected format: AAPL` }],
      });
    },
  );
});

describe('DividendService.options', () => {
  it('lists the stocks of every dividend A→Z, and no description', () => {
    const services = newDividendServices();
    addDividend(services, { stock: 'MSFT', date: '2025-01-01' });
    addDividend(services, { stock: 'AAPL', description: 'Q1' });
    addDividend(services, { stock: 'AAPL' });
    expect(services.dividends.options('stock')).toEqual(['AAPL', 'MSFT']);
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

  it('the broker filter limits dividends to the chosen brokers', () => {
    const services = newDividendServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    addDividend(services);
    const fromXtb = addDividend(services, { broker_id: xtb.id });
    expect(services.dividends.list({ broker_id: [xtb.id] }).items.map((d) => d.id)).toEqual([fromXtb.id]);
  });

  it('search finds a dividend by stock', () => {
    const services = newDividendServices();
    const aapl = addDividend(services, { stock: 'AAPL' });
    addDividend(services, { stock: 'MSFT' });
    expect(services.dividends.list({ search: 'aap' }).items.map((d) => d.id)).toEqual([aapl.id]);
  });

  it('batch update changes date, broker, stock, original currency, and description', () => {
    const services = newDividendServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    const a = addDividend(services);
    const untouched = addDividend(services, { stock: 'MSFT' });
    unwrap(
      services.dividends.batchUpdate([a.id], {
        date: '2026-02-01',
        broker_id: xtb.id,
        stock: 'tsla',
        original_currency: 'USD',
        description: 'Moved',
      }),
    );
    expect(services.dividends.get(a.id)).toMatchObject({
      date: '2026-02-01',
      broker_id: xtb.id,
      stock: 'TSLA',
      original_currency: 'USD',
      description: 'Moved',
    });
    expect(services.dividends.get(untouched.id)).toMatchObject({ stock: 'MSFT', original_currency: 'EUR' });
  });
});

describe('DividendService sorting by broker', () => {
  it('orders dividends by the code of the broker', () => {
    const services = newDividendServices();
    // IBKR is stored first; its code sorts after DEGIRO and before XTB.
    const xtb = unwrap(services.institutions.create({ name: 'A broker', code: 'XTB', kind: 'broker' }));
    const degiro = unwrap(services.institutions.create({ name: 'Degiro', code: 'DEGIRO', kind: 'broker' }));
    const fromXtb = addDividend(services, { broker_id: xtb.id });
    const fromIbkr = addDividend(services);
    const fromDegiro = addDividend(services, { broker_id: degiro.id });
    const sorted = services.dividends.list({ sortBy: 'broker_id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(sorted).toEqual([fromDegiro.id, fromIbkr.id, fromXtb.id]);
  });
});
