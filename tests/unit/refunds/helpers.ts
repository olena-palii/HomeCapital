import { unwrap } from '../helpers';
import { feesSetup } from '../fees/helpers';

export { unwrap };

/**
 * The services of the fee tests, a category Food, and what adds a record of each of the five tables that take
 * refunds: 100 EUR on 2026-03-10, with the given values on top.
 */
export function refundsSetup() {
  const base = feesSetup();
  const { services } = base;
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const expense = (input: Record<string, unknown> = {}) =>
    unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 100,
        original_currency: 'EUR',
        category_id: food.id,
        ...input,
      }),
    );
  /** What adds a record of each table. */
  const add = {
    expenses: expense,
    incomes: base.income,
    dividends: base.dividend,
    commissions: (input: Record<string, unknown> = {}) => base.commission({ original_amount: 100, ...input }),
    taxes: (input: Record<string, unknown> = {}) => base.tax({ original_amount: 100, ...input }),
  };
  return { ...base, food, expense, add };
}

export const TABLES = ['expenses', 'incomes', 'dividends', 'commissions', 'taxes'] as const;
