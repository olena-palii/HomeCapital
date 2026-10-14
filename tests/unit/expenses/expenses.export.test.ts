import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';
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

describe('ExpenseService.describe', () => {
  it('returns batchFields, required and optional import fields, and export columns', () => {
    expect(newExpenseServices().expenses.describe()).toEqual({
      batchFields: ['date', 'original_currency', 'category_id', 'mandatory', 'regular', 'description'],
      importFields: {
        required: ['date', 'original_amount', 'original_currency', 'category'],
        optional: ['mandatory', 'regular', 'description'],
      },
      exportColumns: [
        'date',
        'original_amount',
        'original_currency',
        'amount',
        'currency',
        'category',
        'mandatory',
        'regular',
        'description',
      ],
    });
  });
});
