import { describe, it, expect } from 'vitest';
import { days } from '../unit/rates/helpers';
import { importInto, setup } from '../unit/transactions/helpers';
import { HEAVY, count, scaled } from './scale';

const HEADER = ['date', 'time', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];
const STORED = scaled(20_000, 200_000);
const ROWS = scaled(5_000, 50_000);
const DATES = days('2016-01-01', '2026-03-14');

/** `count` operations from `start` on, spread over `DATES`; every other one has an id. */
function operations(start: number, count: number): string[][] {
  return Array.from({ length: count }, (_, i) => {
    const n = start + i;
    const date = DATES[Math.floor((n * DATES.length) / (STORED + ROWS))];
    const time = `${String(n % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`;
    return [date, time, String(-1 - (n % 997) / 10), 'EUR', `Payment ${n % 300}`, n % 2 === 0 ? `T${n}` : ''];
  });
}

/** A table of 200,000 transactions, then a statement of 50,000 more of the same card (a tenth of them when light). */
describe(`TransactionService on ${count(STORED)} transactions`, () => {
  const { services, mono, black } = setup();

  it(`stores ${count(STORED)} transactions`, () => {
    for (let start = 0; start < STORED; start += ROWS)
      expect(importInto(services, mono.id, black.id, [HEADER, ...operations(start, ROWS)]).imported).toBe(ROWS);
  }, 45_000);

  it(`the first page of the ${count(STORED)} transactions in the default order comes back quickly`, () => {
    const start = performance.now();
    const page = services.transactions.list({ currency: 'EUR', page: 1, size: 50 });
    const elapsed = performance.now() - start;
    expect(page.total).toBe(STORED);
    expect(page.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(2_000);
  });

  it(`a statement import of ${count(ROWS)} rows into them imports all of them`, () => {
    const result = importInto(services, mono.id, black.id, [HEADER, ...operations(STORED, ROWS)]);
    expect([result.imported, result.failed, result.duplicates]).toEqual([ROWS, 0, 0]);
  });
});

/** One statement longer than a function call takes arguments: a check of the limit, so in the heavy run only. */
describe.skipIf(!HEAVY)('TransactionService on a statement of 130,000 rows', () => {
  const { services, mono, black } = setup();
  const LONG = 130_000;

  it('a statement import of 130,000 rows imports all of them', () => {
    const result = importInto(services, mono.id, black.id, [HEADER, ...operations(0, LONG)]);
    expect([result.imported, result.failed]).toEqual([LONG, 0]);
  }, 120_000);
});
