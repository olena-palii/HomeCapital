import { describe, expect, it } from 'vitest';
import { DrizzleReadRepository, DrizzleRepository, expenses, expensesConverted, expensesView, memoryDb } from '@db';
import { UNKNOWN_CATEGORY_ID } from '@services';

describe('DrizzleReadRepository.sum', () => {
  it('supports monthOf grouping and returns count and filled per group', () => {
    const db = memoryDb();
    const expenseRepo = new DrizzleRepository(db, expenses);
    const convertedRepo = new DrizzleRepository(db, expensesConverted);
    const viewRepo = new DrizzleReadRepository(db, expensesView);

    const [e1, e2, e3, e4] = expenseRepo.insert([
      { date: '2026-01-10', original_amount: 100, original_currency: 'UAH', category_id: UNKNOWN_CATEGORY_ID },
      { date: '2026-01-20', original_amount: 50, original_currency: 'EUR', category_id: UNKNOWN_CATEGORY_ID },
      { date: '2026-10-05', original_amount: 200, original_currency: 'UAH', category_id: UNKNOWN_CATEGORY_ID },
      { date: '2026-10-06', original_amount: 30, original_currency: 'CZK', category_id: UNKNOWN_CATEGORY_ID },
    ]).inserted;

    convertedRepo.insert([
      {
        source_id: e1.id,
        date: e1.date,
        original_amount: 100,
        original_currency: 'UAH',
        currency: 'UAH',
        amount: 100,
        rate_match: 'exact',
      },
      {
        source_id: e2.id,
        date: e2.date,
        original_amount: 50,
        original_currency: 'EUR',
        currency: 'UAH',
        amount: null,
        rate_match: 'missing',
      },
      {
        source_id: e3.id,
        date: e3.date,
        original_amount: 200,
        original_currency: 'UAH',
        currency: 'UAH',
        amount: 200,
        rate_match: 'exact',
      },
      {
        source_id: e4.id,
        date: e4.date,
        original_amount: 30,
        original_currency: 'CZK',
        currency: 'UAH',
        amount: null,
        rate_match: 'missing',
      },
    ]);

    const rows = viewRepo
      .sum({
        filter: { currency: 'UAH' },
        column: 'amount',
        groupBy: ['category_id'],
        yearOf: 'date',
        monthOf: 'date',
      })
      .sort((a, b) => (a.month ?? 0) - (b.month ?? 0));

    expect(rows).toEqual([
      { category_id: UNKNOWN_CATEGORY_ID, year: 2026, month: 1, sum: 100, count: 2, filled: 1 },
      { category_id: UNKNOWN_CATEGORY_ID, year: 2026, month: 10, sum: 200, count: 2, filled: 1 },
    ]);
  });

  it('returns sum null with count > 0 and filled 0 when all values in group are null', () => {
    const db = memoryDb();
    const expenseRepo = new DrizzleRepository(db, expenses);
    const convertedRepo = new DrizzleRepository(db, expensesConverted);
    const viewRepo = new DrizzleReadRepository(db, expensesView);

    const [e1] = expenseRepo.insert([
      { date: '2026-03-10', original_amount: 50, original_currency: 'CZK', category_id: UNKNOWN_CATEGORY_ID },
    ]).inserted;

    convertedRepo.insert([
      {
        source_id: e1.id,
        date: e1.date,
        original_amount: 50,
        original_currency: 'CZK',
        currency: 'UAH',
        amount: null,
        rate_match: 'missing',
      },
    ]);

    const rows = viewRepo.sum({
      filter: { currency: 'UAH' },
      column: 'amount',
      groupBy: ['original_currency', 'rate_match'],
    });

    expect(rows).toEqual([{ original_currency: 'CZK', rate_match: 'missing', sum: null, count: 1, filled: 0 }]);
  });
});
