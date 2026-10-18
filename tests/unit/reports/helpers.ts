import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from '../expenses/helpers';
import type { ExpenseServices } from '../expenses/helpers';

export { unwrap, categoryId };
export type { ExpenseServices };

/** Today in report tests: 2026-10-14. */
export const TODAY = new Date(2026, 9, 14, 12, 0, 0);

/** Expense services plus the report service, with today fixed at `TODAY`. */
export function newReportServices(now: () => Date = () => TODAY): ExpenseServices {
  return newExpenseServices(now);
}

/** Stores a rate. */
export function rate(services: ExpenseServices, date: string, from: string, to: string, value: number): void {
  unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
}

/** Adds an expense of `amount` UAH (converted into UAH at rate 1) on `date`. */
export function spend(
  services: ExpenseServices,
  category_id: number,
  date: string,
  amount: number,
  input: Record<string, unknown> = {},
) {
  return unwrap(
    services.expenses.create({
      date,
      original_amount: amount,
      original_currency: 'UAH',
      category_id,
      mandatory: false,
      regular: false,
      ...input,
    }),
  );
}

/**
 * Adds an expense dated today that has no converted amount, so the data months run to today without changing any
 * report amount or row.
 */
export function recordedToday(services: ExpenseServices): void {
  spend(services, categoryId(services, 'Unconverted'), '2026-10-14', 1, { original_currency: 'CZK' });
}
