import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';
import { linksSetup } from '../transaction-links/helpers';
import { UNKNOWN_CATEGORY_ID } from '@services';
import type { ExpenseField } from '@services';

function add(services: ExpenseServices, input: Record<string, unknown>) {
  return unwrap(
    services.expenses.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', ...input }),
  );
}

describe('ExpenseService.export', () => {
  it('returns the chosen columns with category names', () => {
    const services = newExpenseServices();
    add(services, { category_id: categoryId(services, 'Food'), description: 'Lunch', mandatory: true });
    const columns = ['date', 'category', 'original_amount', 'mandatory', 'description'] as ExpenseField[];
    expect(unwrap(services.expenses.export({}, columns))).toEqual([
      ['date', 'category', 'original_amount', 'mandatory', 'description'],
      ['2026-03-10', 'Food', '10', 'Yes', 'Lunch'],
    ]);
  });

  it('writes Unknown as the category of an expense in the Unknown category', () => {
    const services = newExpenseServices();
    add(services, { category_id: UNKNOWN_CATEGORY_ID });
    expect(unwrap(services.expenses.export({}, ['category'] as unknown as ExpenseField[]))).toEqual([
      ['category'],
      ['Unknown'],
    ]);
  });

  it("returns converted amount and currency for the selection's currency, empty when no rate", () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'UAH', rate: 45 }));
    const food = categoryId(services, 'Food');
    add(services, { category_id: food });
    add(services, { category_id: food, original_currency: 'CZK', date: '2026-03-09' });
    const columns = ['date', 'original_amount', 'original_currency', 'amount', 'currency'] as ExpenseField[];
    expect(unwrap(services.expenses.export({ currency: 'UAH' }, columns))).toEqual([
      ['date', 'original_amount', 'original_currency', 'amount', 'currency'],
      ['2026-03-10', '10', 'EUR', '450', 'UAH'],
      ['2026-03-09', '10', 'CZK', '', 'UAH'],
    ]);
  });

  it('export of date, original_amount, original_currency, category, mandatory, regular, description imports back as is', () => {
    const source = newExpenseServices();
    const food = categoryId(source, 'Food');
    add(source, { category_id: food, description: 'Lunch', mandatory: true });
    add(source, {
      category_id: categoryId(source, 'Taxi'),
      original_amount: 12.5,
      original_currency: 'USD',
      date: '2026-03-01',
    });
    const columns = [
      'date',
      'original_amount',
      'original_currency',
      'category',
      'mandatory',
      'regular',
      'description',
    ] as ExpenseField[];
    const table = unwrap(source.expenses.export({}, columns));
    const target = newExpenseServices();
    expect(target.expenses.import(table)).toMatchObject({ imported: 2, failed: 0, created: { category: 2 } });
    expect(unwrap(target.expenses.export({}, columns))).toEqual(table);
  });
});

describe('ExpenseService.export sort', () => {
  it('sorts by description in alphanumeric order, in a default currency and without one', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    for (const description of ['Яблуко', 'Їжа', 'іній', 'Zoo', 'apple'])
      add(services, { category_id: food, description });
    const columns = ['description'] as ExpenseField[];
    const expected = [['description'], ['apple'], ['Zoo'], ['іній'], ['Їжа'], ['Яблуко']];
    expect(unwrap(services.expenses.export({ sortBy: 'description' }, columns))).toEqual(expected);
    expect(unwrap(services.expenses.export({ currency: 'EUR', sortBy: 'description' }, columns))).toEqual(expected);
  });
});

describe('ExpenseService.export sort by a converted column without a default currency', () => {
  it('uses the default order, newest first', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    add(services, { category_id: food, date: '2026-03-01', original_amount: 5 });
    add(services, { category_id: food, date: '2026-03-05', original_amount: 1 });
    const columns = ['date'] as ExpenseField[];
    const expected = [['date'], ['2026-03-05'], ['2026-03-01']];
    expect(unwrap(services.expenses.export({ sortBy: 'amount', sortOrder: 'asc' }, columns))).toEqual(expected);
    expect(unwrap(services.expenses.export({ currency: 'PLN', sortBy: 'amount', sortOrder: 'asc' }, columns))).toEqual(
      expected,
    );
  });
});

describe('ExpenseService.export unknown sort column', () => {
  it('throws an error naming the column and listing the sortable columns', () => {
    const services = newExpenseServices();
    const columns = ['description'] as ExpenseField[];
    expect(() => services.expenses.export({ sortBy: 'foo' as never }, columns)).toThrow(
      'Cannot sort by "foo". Sortable columns: id, created_at',
    );
    expect(() => services.expenses.export({ currency: 'EUR', sortBy: 'foo' as never }, columns)).toThrow(
      'Cannot sort by "foo". Sortable columns: id, created_at',
    );
  });
});

describe('ExpenseService.export of a record made of a transaction', () => {
  it('the export of a table includes bank_description of the transaction when asked, and an import ignores it', () => {
    const { services, food, link } = linksSetup();
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id, description: 'Weekly' });
    unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 10,
        original_currency: 'EUR',
        category_id: food.id,
        description: 'Typed',
      }),
    );
    const columns = ['description', 'bank_description', 'original_amount'] as ExpenseField[];

    const exported = unwrap(services.expenses.export({ sortBy: 'id', sortOrder: 'asc' }, columns));
    expect(exported).toEqual([
      ['description', 'bank_description', 'original_amount'],
      ['Weekly', 'Groceries', '45'],
      ['Typed', '', '10'],
    ]);

    const fresh = newExpenseServices();
    const result = fresh.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category', 'bank_description'],
      ['2026-03-10', '45', 'EUR', 'Food', 'Groceries'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(fresh.expenses.list().items[0]).toMatchObject({ transaction_id: null, description: null });
  });
});
