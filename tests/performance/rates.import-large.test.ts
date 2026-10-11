import { describe, it, expect } from 'vitest';
import { newRateService, days } from '../unit/rates/helpers';

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];
const PAIRS = [
  ['EUR', 'USD'],
  ['USD', 'EUR'],
  ['EUR', 'UAH'],
  ['UAH', 'EUR'],
];

/** 4 pairs over 5,000 days ending before the test clock's today: 20,000 rows. */
function rows(rate = '1.5'): string[][] {
  return days('2012-01-01', '2026-03-14')
    .slice(-5000)
    .flatMap((date) => PAIRS.map(([from, to]) => [date, from, to, rate]));
}

describe('RateService.import (large files)', () => {
  it('rate import of 20,000 rows imports all of them', () => {
    const service = newRateService();
    const res = service.import([HEADER, ...rows()]);
    expect(res).toMatchObject({ imported: 20000, updated: 0, duplicates: 0, failed: 0 });
    expect(service.list().total).toBe(20000);
  });

  it('rate import of 20,000 rows updates every changed stored rate', () => {
    const service = newRateService();
    service.import([HEADER, ...rows('1.5')]);
    const res = service.import([HEADER, ...rows('1.6')]);
    expect(res).toMatchObject({ imported: 0, updated: 20000, duplicates: 0, failed: 0 });
    expect(new Set(service.list({ size: 20000 }).items.map((r) => r.rate))).toEqual(new Set([1.6]));
  });
});
