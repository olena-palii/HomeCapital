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
