import { describe, expect, it } from 'vitest';
import { DrizzleRepository, expenses, memoryDb } from '@db';
import { UNKNOWN_CATEGORY_ID } from '@services';

/** Expenses of 10, 20, 30, and 40, the last one without a description. */
function setup() {
  const repo = new DrizzleRepository(memoryDb(), expenses);
  const row = (date: string, amount: number, currency: string, description: string | null) => ({
    date,
    original_amount: amount,
    original_currency: currency,
    category_id: UNKNOWN_CATEGORY_ID,
    description,
  });
  repo.insert([
    row('2026-01-10', 10, 'UAH', 'bread'),
    row('2026-02-10', 20, 'EUR', 'milk'),
    row('2026-03-10', 30, 'UAH', 'tea'),
    row('2026-04-10', 40, 'CZK', null),
  ]);
  const amounts = (options: Parameters<typeof repo.export>[0]['selection']) =>
    repo
      .export({ selection: options, sort: [{ column: 'original_amount', order: 'asc' }] })
      .map((r) => r.original_amount);
  return { repo, amounts };
}

describe('FilterOptions', () => {
  it('anyOf keeps a row when any alternative of each group holds, and every condition of that alternative', () => {
    const { amounts } = setup();
    const january = { ranges: [{ column: 'date' as const, lte: '2026-01-31' }] };
    const czk = { oneOf: [{ column: 'original_currency' as const, values: ['CZK'] }] };
    expect(amounts({ anyOf: [[january, czk]] })).toEqual([10, 40]);
    // Two groups both hold.
    const cheap = { ranges: [{ column: 'original_amount' as const, lte: 20 }] };
    const tea = { filter: { description: 'tea' } };
    expect(
      amounts({
        anyOf: [
          [january, czk],
          [cheap, tea],
        ],
      }),
    ).toEqual([10]);
    // An alternative is its conditions together, and the group goes with the other conditions of the filter.
    const uahFromMarch = {
      filter: { original_currency: 'UAH' },
      ranges: [{ column: 'date' as const, gte: '2026-03-01' }],
    };
    expect(amounts({ anyOf: [[uahFromMarch, czk]] })).toEqual([30, 40]);
    expect(amounts({ anyOf: [[uahFromMarch, czk]], filter: { original_currency: 'CZK' } })).toEqual([40]);
    // A group without alternatives keeps every row.
    expect(amounts({ anyOf: [[]] })).toEqual([10, 20, 30, 40]);
  });

  it('notNull keeps the rows that have a value in every given column, in an alternative too', () => {
    const { repo, amounts } = setup();
    expect(amounts({ notNull: ['description'] })).toEqual([10, 20, 30]);
    expect(
      amounts({
        anyOf: [
          [{ notNull: ['description'], filter: { original_currency: 'UAH' } }, { filter: { description: null } }],
        ],
      }),
    ).toEqual([10, 30, 40]);
    expect(repo.totals({ notNull: ['description'], column: 'original_amount' })).toEqual({
      sum: 60,
      count: 3,
      filled: 3,
    });
  });
});
