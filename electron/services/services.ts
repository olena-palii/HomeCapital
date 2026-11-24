import {
  DrizzleReadRepository,
  DrizzleRepository,
  accounts,
  categories,
  commissions,
  commissionsConverted,
  commissionsView,
  countries,
  currencies,
  dividends,
  dividendsConverted,
  dividendsView,
  expenses,
  expensesConverted,
  expensesView,
  balances,
  balancesConverted,
  balancesView,
  incomeCategories,
  incomes,
  institutions,
  incomesConverted,
  incomesView,
  rates,
  rateSyncs,
  taxes,
  taxesConverted,
  taxesView,
} from '@db';
import type { DrizzleDB } from '@db';
import type { RatesClient } from './clients';
import { CatalogService } from './catalogs';
import { CategoryService } from './categories';
import { IncomeCategoryService } from './income-categories';
import { InstitutionService } from './institutions';
import { AccountService } from './accounts';
import { CurrencyService } from './currencies';
import { RateService } from './rates';
import { ExpenseService } from './expenses';
import { DividendService } from './dividends';
import { BalanceService } from './balances';
import { ExpenseReportService } from './expense-reports';
import { IncomeService } from './incomes';
import { TaxService } from './taxes';
import { CommissionService } from './commissions';
import { YearService } from './years';
import { FileService } from './files';
import type { ChooseSavePath } from './files';

/**
 * Builds every service on one database. Build one set per database: converted services subscribe to rate and
 * default-currency changes in their constructors.
 * @param db - migrated connection.
 * @param client - online source of rates.
 * @param now - clock that sets today's date.
 * @param chooseSavePath - asks where to save a file; by default the user always cancels, for tests and seeds.
 * @returns the services by name.
 */
export function createServices(
  db: DrizzleDB,
  client: RatesClient,
  now: () => Date = () => new Date(),
  chooseSavePath: ChooseSavePath = () => Promise.resolve(null),
) {
  const currencyRepo = new DrizzleRepository(db, currencies);
  const currencyService = new CurrencyService(currencyRepo);
  const rateService = new RateService(
    new DrizzleRepository(db, rates),
    currencyRepo,
    new DrizzleRepository(db, rateSyncs),
    client,
    now,
  );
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
  const incomeCategoryService = new IncomeCategoryService(new DrizzleRepository(db, incomeCategories));
  const incomeRepo = new DrizzleRepository(db, incomes);
  const incomeService = new IncomeService(
    incomeRepo,
    new DrizzleReadRepository(db, incomesView),
    new DrizzleRepository(db, incomesConverted),
    incomeCategoryService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(incomeService);
  const institutionService = new InstitutionService(new DrizzleRepository(db, institutions), now);
  const dividendRepo = new DrizzleRepository(db, dividends);
  const dividendService = new DividendService(
    dividendRepo,
    new DrizzleReadRepository(db, dividendsView),
    new DrizzleRepository(db, dividendsConverted),
    institutionService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(dividendService);
  institutionService.addRecordsSource('broker', (id) => dividendService.hasBroker(id));
  const countryService = new CatalogService(new DrizzleRepository(db, countries));
  const taxRepo = new DrizzleRepository(db, taxes);
  const taxService = new TaxService(
    taxRepo,
    new DrizzleReadRepository(db, taxesView),
    new DrizzleRepository(db, taxesConverted),
    countryService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(taxService);
  const commissionRepo = new DrizzleRepository(db, commissions);
  const commissionService = new CommissionService(
    commissionRepo,
    new DrizzleReadRepository(db, commissionsView),
    new DrizzleRepository(db, commissionsConverted),
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(commissionService);
  const accountService = new AccountService(
    new DrizzleRepository(db, accounts),
    institutionService,
    currencyService,
    now,
  );
  const balanceRepo = new DrizzleRepository(db, balances);
  const balanceService = new BalanceService(
    balanceRepo,
    new DrizzleReadRepository(db, balancesView),
    new DrizzleRepository(db, balancesConverted),
    accountService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(balanceService);
  accountService.setBalancesSource((id) => balanceService.currenciesOf(id));
  // A new default currency's rate history downloads in the background.
  currencyService.onDefaultAdded(() => void rateService.syncAll());
  return {
    countries: countryService,
    categories: categoryService,
    incomeCategories: incomeCategoryService,
    institutions: institutionService,
    accounts: accountService,
    currencies: currencyService,
    rates: rateService,
    expenses: expenseService,
    incomes: incomeService,
    dividends: dividendService,
    taxes: taxService,
    commissions: commissionService,
    balances: balanceService,
    years: new YearService([expenseRepo, incomeRepo, dividendRepo, taxRepo, commissionRepo, balanceRepo], now),
    expenseReports: new ExpenseReportService(expenseViewRepo, categoryService, currencyService),
    files: new FileService(chooseSavePath),
  };
}

export type Services = ReturnType<typeof createServices>;

/**
 * Background work when the app opens: one sync of the rates, for the days that passed since the last run and the
 * rates that records written before the last close still lack.
 * @param services - the services of `createServices`.
 * @returns resolves when the sync is done; it never rejects.
 */
export async function startServices(services: Services): Promise<void> {
  await services.rates.syncAll();
}
