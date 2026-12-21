import { describe, expect, it } from 'vitest';
import { memoryDb } from '@db';
import { days, NOW } from '../unit/rates/helpers';
import { importInto, setup } from '../unit/transactions/helpers';
import { inCopy } from '../../electron/mcp/sandbox';
import { count, scaled } from './scale';

const HEADER = ['date', 'time', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];
const STORED = scaled(20_000, 200_000);
const ROWS = 5_000;
const DATES = days('2016-01-01', '2026-03-14');

function operations(start: number, rows: number): string[][] {
  return Array.from({ length: rows }, (_, i) => {
    const n = start + i;
    const date = DATES[Math.floor((n * DATES.length) / STORED)];
    const time = `${String(n % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`;
    return [date, time, String(-1 - (n % 997) / 10), 'EUR', `Payment ${n % 300}`, `T${n}`];
  });
}

describe(`a copy of the database for a preview, over ${count(STORED)} transactions of 10 years`, () => {
  const db = memoryDb();
  const { services, mono, black } = setup(db);

  it(`stores ${count(STORED)} transactions`, () => {
    for (let start = 0; start < STORED; start += ROWS)
      expect(importInto(services, mono.id, black.id, [HEADER, ...operations(start, ROWS)]).imported).toBe(ROWS);
  }, 120_000);

  it('is made, read, and closed in less than a second', () => {
    const start = performance.now();
    const total = inCopy(db, () => NOW, (copy) => copy.transactions.list({ size: 1 }).total);
    const elapsed = performance.now() - start;

    expect(total).toBe(STORED);
    expect(elapsed).toBeLessThan(1_000);
  });
});
