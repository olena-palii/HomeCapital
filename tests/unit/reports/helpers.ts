import { unwrap } from '../helpers';
import { newExpenseServices, categoryId, stored } from '../expenses/helpers';
import type { ExpenseServices } from '../expenses/helpers';

export { unwrap, categoryId };
export type { ExpenseServices };

export const TODAY = new Date(2026, 9, 14, 12, 0, 0);

export function newReportServices(now: () => Date = () => TODAY): ExpenseServices {
  return newExpenseServices(now);
}

export function rate(services: ExpenseServices, date: string, from: string, to: string, value: number): void {
  unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
}

export function spend(
  services: ExpenseServices,
  category_id: number,
  date: string,
  amount: number,
  input: Record<string, unknown> = {},
) {
  return stored(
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
