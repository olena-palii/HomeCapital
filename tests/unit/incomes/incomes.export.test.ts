import { describe, it, expect } from 'vitest';
import type { IncomeField } from '@services';
import { unwrap } from '../helpers';
import { newIncomeServices, incomeCategoryId } from './helpers';

const COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'category',
  'description',
] as IncomeField[];

describe('IncomeService.export', () => {
  it('exports an income with its converted amount and category name', () => {
    const services = newIncomeServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    unwrap(
      services.incomes.create({
        date: '2026-03-10',
        original_amount: 100,
        original_currency: 'USD',
        category_id: incomeCategoryId(services),
        description: 'March pay',
      }),
    );
    expect(unwrap(services.incomes.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-10', '100', 'USD', '50', 'EUR', 'Salary', 'March pay'],
    ]);
  });
});

describe('IncomeService.export passive', () => {
  it('an export of incomes with the column passive can be imported back with the same passive', () => {
    const services = newIncomeServices();
    const categoryId = incomeCategoryId(services);
    const input = { original_currency: 'EUR', category_id: categoryId };
    unwrap(services.incomes.create({ ...input, date: '2026-03-10', original_amount: 1, passive: true }));
    unwrap(services.incomes.create({ ...input, date: '2026-03-11', original_amount: 2, passive: false }));
    const columns = ['date', 'original_amount', 'original_currency', 'category', 'passive'] as IncomeField[];

    const file = unwrap(services.incomes.export({}, columns));
    const other = newIncomeServices();
    other.incomes.import(file);

    expect(other.incomes.list({}).items.map(({ date, passive }) => ({ date, passive }))).toEqual([
      { date: '2026-03-11', passive: false },
      { date: '2026-03-10', passive: true },
    ]);
  });
});
