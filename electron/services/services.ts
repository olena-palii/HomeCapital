import {
  DrizzleReadRepository,
  DrizzleRepository,
  categories,
  currencies,
  expenses,
  expensesConverted,
  expensesView,
  rates,
} from '@db';
import type { DrizzleDB } from '@db';
import type { RatesClient } from './clients';
import { CategoryService } from './categories';
import { CurrencyService } from './currencies';
import { RateService } from './rates';
import { ExpenseService } from './expenses';
import { ExpenseReportService } from './expense-reports';
import { YearService } from './years';

/**
 * Builds every service on one database. Build one set per database: converted services subscribe to rate and
 * default-currency changes in their constructors.
 * @param db - migrated connection.
 * @param client - online source of rates.
 * @param now - clock that sets today's date.
 * @returns the services by name.
 */
export function createServices(db: DrizzleDB, client: RatesClient, now: () => Date = () => new Date()) {
  const currencyRepo = new DrizzleRepository(db, currencies);
  const currencyService = new CurrencyService(currencyRepo);
  const rateService = new RateService(new DrizzleRepository(db, rates), currencyRepo, client, now);
  const categoryService = new CategoryService(new DrizzleRepository(db, categories));
  const expenseRepo = new DrizzleRepository(db, expenses);
  const expenseViewRepo = new DrizzleReadRepository(db, expensesView);
  const expenseService = new ExpenseService(
    expenseRepo,
    expenseViewRepo,
    new DrizzleRepository(db, expensesConverted),
    categoryService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(expenseService);
  // A new default currency's rate history downloads in the background.
  currencyService.onDefaultAdded(() => void rateService.syncAll());
  return {
    categories: categoryService,
    currencies: currencyService,
    rates: rateService,
    expenses: expenseService,
    years: new YearService([expenseRepo], now),
    expenseReports: new ExpenseReportService(expenseViewRepo, categoryService, currencyService),
  };
}

export type Services = ReturnType<typeof createServices>;
