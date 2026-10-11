import { describe, it, expect } from 'vitest';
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

  it('list search matches part of a currency code', () => {
    expect(seeded().list({ search: 'Cz' }).items.map(key)).toEqual(['2026-03-12 CZK-EUR', '2026-03-10 EUR-CZK']);
  });
});
