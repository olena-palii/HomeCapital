import { CategoryService, CurrencyService, ExpenseReportService, ExpenseService, RateService } from '@services';
import {
  memoryDb,
  DrizzleReadRepository,
  DrizzleRepository,
  categories,
  currencies,
  expenses,
  expensesConverted,
  expensesView,
  rates,
} from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { NOW };

export type ExpenseServices = {
  expenses: ExpenseService;
  reports: ExpenseReportService;
  categories: CategoryService;
  rates: RateService;
  currencies: CurrencyService;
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
  const db = memoryDb();
  const currencyRepo = new DrizzleRepository(db, currencies);
  const currencyService = new CurrencyService(currencyRepo);
  const rateService = new RateService(new DrizzleRepository(db, rates), currencyRepo, client, now);
  const categoryService = new CategoryService(new DrizzleRepository(db, categories));
  const expenseRepo = new DrizzleRepository(db, expenses);
  const viewRepo = new DrizzleReadRepository(db, expensesView);
  const expenseService = new ExpenseService(
    expenseRepo,
    viewRepo,
    new DrizzleRepository(db, expensesConverted),
    categoryService,
    rateService,
    currencyService,
    now,
  );
  return {
    expenses: expenseService,
    reports: new ExpenseReportService(viewRepo, expenseRepo, categoryService, currencyService, now),
    categories: categoryService,
    rates: rateService,
    currencies: currencyService,
    client,
  };
}

/** Creates a category and returns its id. */
export function categoryId(services: ExpenseServices, name = 'Food'): number {
  const res = services.categories.create({ name });
  if (!res.ok) throw new Error(res.issues.map((i) => i.message).join('; '));
  return res.data.id;
}
