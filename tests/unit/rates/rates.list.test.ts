import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newRateService } from './helpers';

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

function seeded() {
  const service = newRateService();
  service.import([
    HEADER,
    ['2026-03-09', 'USD', 'UAH', '41'],
    ['2026-03-10', 'USD', 'UAH', '41.5'],
    ['2026-03-10', 'EUR', 'UAH', '45'],
    ['2026-03-10', 'EUR', 'CZK', '25'],
    ['2026-03-12', 'CZK', 'EUR', '0.04'],
  ]);
  return service;
}

const key = (r: { date: string; from_currency: string; to_currency: string }) =>
  `${r.date} ${r.from_currency}-${r.to_currency}`;

describe('RateService.list', () => {
  it('list sorts by date descending, then from and to ascending, by default', () => {
    expect(seeded().list().items.map(key)).toEqual([
      '2026-03-12 CZK-EUR',
      '2026-03-10 EUR-CZK',
      '2026-03-10 EUR-UAH',
      '2026-03-10 USD-UAH',
      '2026-03-09 USD-UAH',
    ]);
  });

  it('list sorts by a chosen column in the chosen order', () => {
    expect(
      seeded()
        .list({ sortBy: 'rate', sortOrder: 'asc' })
        .items.map((r) => r.rate),
    ).toEqual([0.04, 25, 41, 41.5, 45]);
  });

  it('list paginates results with total and total pages', () => {
    const res = seeded().list({ page: 2, size: 2 });
    expect(res.items.map(key)).toEqual(['2026-03-10 EUR-UAH', '2026-03-10 USD-UAH']);
    expect(res).toMatchObject({ total: 5, totalPages: 3, page: 2, size: 2 });
  });

  it('list filters by from_currency and to_currency', () => {
    const service = seeded();
    expect(service.list({ from_currency: ['EUR'] }).items.map(key)).toEqual([
      '2026-03-10 EUR-CZK',
      '2026-03-10 EUR-UAH',
    ]);
    expect(service.list({ from_currency: ['USD'], to_currency: ['UAH'] }).total).toBe(2);
  });

  it('list filters by several currencies at once', () => {
    const service = seeded();
    expect(service.list({ from_currency: ['USD', 'CZK'] }).items.map(key)).toEqual([
      '2026-03-12 CZK-EUR',
      '2026-03-10 USD-UAH',
      '2026-03-09 USD-UAH',
    ]);
  });

  it('list matches currency codes ignoring case and surrounding spaces', () => {
    expect(seeded().list({ from_currency: [' usd '] }).total).toBe(2);
  });

  it('list ignores blank currency codes', () => {
    expect(seeded().list({ from_currency: ['  '] }).total).toBe(5);
  });

  it('list treats an empty currency list as no filter', () => {
    expect(seeded().list({ from_currency: [] }).total).toBe(5);
  });

  it('list filters by an inclusive date_from / date_to range', () => {
    const service = seeded();
    expect(service.list({ date_from: '2026-03-10', date_to: '2026-03-10' }).total).toBe(3);
    expect(service.list({ date_from: '2026-03-10' }).total).toBe(4);
    expect(service.list({ date_to: '2026-03-09' }).items.map(key)).toEqual(['2026-03-09 USD-UAH']);
  });

  it('list searches by currency code', () => {
    const service = seeded();
    expect(service.list({ search: 'czk' }).items.map(key)).toEqual(['2026-03-12 CZK-EUR', '2026-03-10 EUR-CZK']);
  });

  it('list search matches part of the date', () => {
    const service = seeded();
    service.import([HEADER, ['2026-02-28', 'USD', 'UAH', '40']]);

    expect(service.list({ search: '2026-03' }).total).toBe(5);
    expect(service.list({ search: '03-1' }).items.map(key)).toEqual([
      '2026-03-12 CZK-EUR',
      '2026-03-10 EUR-CZK',
      '2026-03-10 EUR-UAH',
      '2026-03-10 USD-UAH',
    ]);
  });

  it('list search matches part of a currency code', () => {
    expect(seeded().list({ search: 'Cz' }).items.map(key)).toEqual(['2026-03-12 CZK-EUR', '2026-03-10 EUR-CZK']);
  });
});

describe('RateService.list unknown sort column', () => {
  it('throws an error naming the column and listing the sortable columns', () => {
    expect(() => newRateService().list({ sortBy: 'foo' as never })).toThrow(
      'Cannot sort by "foo". Sortable columns: id, created_at, updated_at, origin, date, from_currency, to_currency, rate',
    );
  });
});

describe('RateService.list sortable columns', () => {
  it('sorts by every column of a listed row', () => {
    const service = seeded();
    for (const sortBy of Object.keys(service.list().items[0])) {
      expect(() => service.list({ sortBy: sortBy as never })).not.toThrow();
    }
  });
});

describe('RateService origin filter', () => {
  function oneRateOfEachSourceOnItsOwnDate() {
    const service = newRateService();
    service.create({ date: '2026-03-01', from_currency: 'USD', to_currency: 'UAH', rate: 41 });
    service.import([HEADER, ['2026-03-02', 'USD', 'UAH', '41.1']]);
    service.seed([HEADER, ['2026-03-03', 'USD', 'UAH', '41.2']]);
    return service;
  }

  it('list with origin returns only the rates of those sources', () => {
    expect(
      oneRateOfEachSourceOnItsOwnDate()
        .list({ origin: ['manual', 'imported'] })
        .items.map((r) => [r.date, r.origin]),
    ).toEqual([
      ['2026-03-02', 'imported'],
      ['2026-03-01', 'manual'],
    ]);
  });

  it('list with an empty origin, or with only values that are not sources, returns every rate', () => {
    const service = oneRateOfEachSourceOnItsOwnDate();

    expect(service.list({ origin: [] }).total).toBe(3);
    expect(service.list({ origin: ['entered' as never] }).total).toBe(3);
  });

  it('batchDelete and export of a filter with origin reach only the rates of those sources', () => {
    const service = oneRateOfEachSourceOnItsOwnDate();

    expect(unwrap(service.export({ origin: ['preloaded'] }, ['date', 'origin']))).toEqual([
      ['date', 'origin'],
      ['2026-03-03', 'Preloaded'],
    ]);
    expect(unwrap(service.batchDelete({ origin: ['manual'] }))).toMatchObject({ deleted: 1 });
    expect(service.list().items.map((r) => r.origin)).toEqual(['preloaded', 'imported']);
  });
});

describe('RateService.currencies', () => {
  it('currencies lists every currency with a stored rate once: default ones in default order, then A→Z', () => {
    const service = seeded();
    service.import([HEADER, ['2026-03-11', 'PLN', 'GBP', '0.2'], ['2026-03-11', 'CHF', 'EUR', '1.05']]);

    expect(service.currencies()).toEqual(['EUR', 'USD', 'UAH', 'CZK', 'CHF', 'GBP', 'PLN']);
  });

  it('currencies returns an empty list when no rate is stored', () => {
    expect(newRateService().currencies()).toEqual([]);
  });
});

describe('RateService.summary', () => {
  it('counts the rates with the currency on either side and gives their earliest and latest date', () => {
    const service = seeded();
    expect(service.summary('EUR')).toEqual({ count: 3, first: '2026-03-10', last: '2026-03-12' });
    expect(service.summary('UAH')).toEqual({ count: 3, first: '2026-03-09', last: '2026-03-10' });
    expect(service.summary('CZK')).toEqual({ count: 2, first: '2026-03-10', last: '2026-03-12' });
  });

  it('is 0 with no dates for a currency without rates, and for a code that is not a currency', () => {
    const service = seeded();
    expect(service.summary('GBP')).toEqual({ count: 0, first: null, last: null });
    expect(service.summary('XXX')).toEqual({ count: 0, first: null, last: null });
  });
});
