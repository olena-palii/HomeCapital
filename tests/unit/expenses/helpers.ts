import { createServices } from '@services';
import type {
  CategoryService,
  CurrencyService,
  ExpenseReportService,
  ExpenseService,
  RateService,
  YearService,
} from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { NOW };

export type ExpenseServices = {
  expenses: ExpenseService;
  reports: ExpenseReportService;
  categories: CategoryService;
  rates: RateService;
  currencies: CurrencyService;
  years: YearService;
  client: FakeRatesClient;
};

/**
 * Expense service plus the services it depends on, all on one in-memory DB.
 * Default currencies are the migration defaults; the fake rates client returns no rates unless told otherwise.
 */
export function newExpenseServices(
  now: () => Date = () => NOW,
  client: FakeRatesClient = new FakeRatesClient(() => undefined),
): ExpenseServices {
  const { expenseReports, ...services } = createServices(memoryDb(), client, now);
  return { ...services, reports: expenseReports, client };
}

/** Creates a category and returns its id. */
export function categoryId(services: ExpenseServices, name = 'Food'): number {
  const res = services.categories.create({ name });
  if (!res.ok) throw new Error(res.issues.map((i) => i.message).join('; '));
  return res.data.id;
}
