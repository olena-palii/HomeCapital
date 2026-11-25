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
  investments,
  investmentsConverted,
  investmentsView,
  expenses,
  expensesConverted,
  expensesView,
  balances,
  balancesConverted,
  balancesView,
  incomeCategories,
  incomeCategoryTaxes,
  incomes,
  institutions,
  incomesConverted,
  incomesView,
  rates,
  rateSyncs,
  stocks,
  taxes,
  taxesConverted,
  taxesView,
} from '@db';
import type { DrizzleDB } from '@db';
import type { RatesClient } from './clients';
import type { Transact } from './core';
import { CatalogService } from './catalogs';
import { CategoryService } from './categories';
import { IncomeCategoryService } from './income-categories';
import { InstitutionService } from './institutions';
import { StockService } from './stocks';
import { AccountService } from './accounts';
import { CurrencyService } from './currencies';
import { RateService } from './rates';
import { ExpenseService } from './expenses';
import { DividendService } from './dividends';
import { InvestmentService } from './investments';
import { BalanceService } from './balances';
import { ExpenseReportService } from './expense-reports';
import { IncomeService } from './incomes';
import { TaxService } from './taxes';
import { CommissionService } from './commissions';
import { YearService } from './years';
import { FileService } from './files';
import type { ChooseSavePath } from './files';
import { TransferService } from './transfer';
import type { ChooseFolder } from './transfer';

/**
 * Builds every service on one database. Build one set per database: converted services subscribe to rate and
 * default-currency changes in their constructors.
 * @param db - migrated connection.
 * @param client - online source of rates.
 * @param now - clock that sets today's date.
 * @param chooseSavePath - asks where to save a file; by default the user always cancels, for tests and seeds.
 * @param chooseFolder - asks for a folder of data files; by default the user always cancels, for tests and seeds.
 * @returns the services by name.
 */
export function createServices(
  db: DrizzleDB,
  client: RatesClient,
  now: () => Date = () => new Date(),
  chooseSavePath: ChooseSavePath = () => Promise.resolve(null),
  chooseFolder: ChooseFolder = () => Promise.resolve(null),
) {
  const transact: Transact = (work) => db.transaction(() => work());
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
  const incomeCategoryService = new IncomeCategoryService(
    new DrizzleRepository(db, incomeCategories),
    new DrizzleRepository(db, incomeCategoryTaxes),
    now,
  );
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
  const stockService = new StockService(new DrizzleRepository(db, stocks), currencyService, now);
  const dividendRepo = new DrizzleRepository(db, dividends);
  const dividendService = new DividendService(
    dividendRepo,
    new DrizzleReadRepository(db, dividendsView),
    new DrizzleRepository(db, dividendsConverted),
    institutionService,
    incomeCategoryService,
    stockService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(dividendService);
  institutionService.addRecordsSource('broker', (id) => dividendService.hasBroker(id));
  const investmentRepo = new DrizzleRepository(db, investments);
  const investmentService = new InvestmentService(
    investmentRepo,
    new DrizzleReadRepository(db, investmentsView),
    new DrizzleRepository(db, investmentsConverted),
    institutionService,
    stockService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(investmentService);
  institutionService.addRecordsSource('broker', (id) => investmentService.hasBroker(id));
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
    institutionService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(commissionService);
  institutionService.addRecordsSource('bank', (id) => commissionService.hasInstitution(id, ['atm', 'banking']));
  institutionService.addRecordsSource('broker', (id) => commissionService.hasInstitution(id, ['broker']));
  const accountService = new AccountService(
    new DrizzleRepository(db, accounts),
    institutionService,
    currencyService,
    now,
  );
  // Expenses of a category with another target are written through the tax and commission services.
  const expenseRepo = new DrizzleRepository(db, expenses);
  const expenseViewRepo = new DrizzleReadRepository(db, expensesView);
  const expenseService = new ExpenseService(
    expenseRepo,
    expenseViewRepo,
    new DrizzleRepository(db, expensesConverted),
    categoryService,
    { taxes: taxService, commissions: commissionService },
    transact,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(expenseService);
  categoryService.addRecordsSource((id) => expenseService.hasCategory(id));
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
  const transferService = new TransferService(
    {
      rates: rateService,
      categories: categoryService,
      incomeCategories: incomeCategoryService,
      institutions: institutionService,
      accounts: accountService,
      stocks: stockService,
      expenses: expenseService,
      incomes: incomeService,
      dividends: dividendService,
      investments: investmentService,
      taxes: taxService,
      commissions: commissionService,
      balances: balanceService,
    },
    chooseFolder,
    transact,
  );
  return {
    countries: countryService,
    categories: categoryService,
    incomeCategories: incomeCategoryService,
    institutions: institutionService,
    stocks: stockService,
    accounts: accountService,
    currencies: currencyService,
    rates: rateService,
    expenses: expenseService,
    incomes: incomeService,
    dividends: dividendService,
    investments: investmentService,
    taxes: taxService,
    commissions: commissionService,
    balances: balanceService,
    years: new YearService(
      [expenseRepo, incomeRepo, dividendRepo, investmentRepo, taxRepo, commissionRepo, balanceRepo],
      now,
      [taxRepo],
    ),
    expenseReports: new ExpenseReportService(expenseViewRepo, categoryService, currencyService),
    files: new FileService(chooseSavePath),
    transfer: transferService,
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
