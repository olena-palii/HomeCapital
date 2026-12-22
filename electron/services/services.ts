import {
  DrizzleReadRepository,
  DrizzleRepository,
  ListingRepository,
  ProposalOptions,
  overOptions,
  TransactionOrder,
  accounts,
  accountStartBalances,
  cards,
  categories,
  commissions,
  commissionsConverted,
  commissionsView,
  countries,
  currencies,
  cryptoCurrencies,
  cryptoCurrenciesView,
  dividends,
  dividendsConverted,
  dividendsView,
  investments,
  investmentsConverted,
  investmentsView,
  cryptoInvestments,
  cryptoInvestmentsConverted,
  cryptoInvestmentsView,
  expenses,
  expensesConverted,
  expensesView,
  balances,
  balancesConverted,
  balancesView,
  transfers,
  transferSides,
  transferSidesConverted,
  transferSidesView,
  transfersFlatView,
  transfersView,
  incomeCategories,
  incomeCategoryTaxes,
  incomes,
  institutions,
  incomesConverted,
  incomesView,
  rates,
  rateSyncs,
  stockPrices,
  stockPriceSyncs,
  stocks,
  taxes,
  taxesConverted,
  taxesView,
  statements,
  statementImports,
  statementFormats,
  statementImportsView,
  statementTransactions,
  transactions,
  transactionsConverted,
  transactionsOrderedView,
  transactionsPlainView,
  transactionsView,
  transactionRecordsView,
  timeZones,
  rules,
  ruleCategories,
  ruleConditions,
  rulePeriods,
  ruleResults,
  ruleResultLabelsView,
  rulesView,
  rulesWithConditionsView,
  proposalCandidates,
  transactionProposalKindsView,
  approvals,
  approvalItems,
  debts,
  debtRecords,
  debtRecordsConverted,
  debtRecordsView,
  bankConnections,
  bankConnectionAccounts,
  transactionReviews,
  openReviewsView,
  vacationFitsView,
  versions,
  versionsView,
} from '@db';
import type { DrizzleDB, OptionSource, ReadRepository, TableSource } from '@db';
import { ClientError } from './clients';
import type { BankClient } from './clients/banks/client';
import { BankConnectionService } from './bank-connections';
import type { Banks } from './bank-connections';
import type { RatesClient, StockPricesClient } from './clients';
import type { Transact } from './core';
import { CatalogService } from './catalogs';
import { TimeZoneService } from './time-zones';
import { CategoryService } from './categories';
import { IncomeCategoryService } from './income-categories';
import { InstitutionService } from './institutions';
import { StockService } from './stocks';
import { StockPriceService } from './stock-prices';
import { AccountService } from './accounts';
import { CardService } from './cards';
import { CurrencyService } from './currencies';
import { RateService } from './rates';
import { ExpenseService } from './expenses';
import { DividendService } from './dividends';
import { InvestmentService } from './investments';
import { BalanceService } from './balances';
import { AccountBalanceService } from './account-balances';
import { BalanceCheckService } from './balance-checks';
import { CapitalReportService } from './capital-reports';
import { CryptoCurrencyService, CryptoCurrencyStore } from './crypto-currencies';
import { CryptoInvestmentService } from './crypto-investments';
import { TransferService } from './transfers';
import { TransferSideService, TransferStore } from './transfer-sides';
import { StatementService } from './statements';
import { StatementImportService, StatementImportStore } from './statement-imports';
import { TransactionService } from './transactions';
import { StatementFormatService } from './statement-formats';
import { ExpenseReportService } from './expense-reports';
import { IncomeReportService } from './income-reports';
import { TaxFeeReportService } from './tax-fee-reports';
import { IncomeService } from './incomes';
import { TaxService } from './taxes';
import { CommissionService } from './commissions';
import { FeeService } from './fees';
import { RefundService } from './refunds';
import { TransactionLinkService } from './transaction-links';
import { TaxesDueService } from './taxes-due';
import { PortfolioValuationService } from './portfolio-valuation';
import { InvestmentReportService } from './investment-reports';
import { CashFlowReportService } from './cash-flow-reports';
import { ComparisonReportService } from './comparison-reports';
import { YearService } from './years';
import { FileService } from './files';
import type { ChooseSavePath } from './files';
import { DataTransferService } from './data-transfer';
import { RuleService, RuleStore } from './rules';
import { ProposalService } from './proposals';
import { ApprovalService } from './approvals';
import { TransactionHistoryService } from './transaction-history';
import { DebtService } from './debts';
import { DebtReportService } from './debt-reports';
import { DebtRecordService } from './debt-records';
import type { ChooseFolder } from './data-transfer';
import { VersionService, VersionStore } from './versions';

const UNREACHABLE_PRICES_CLIENT: StockPricesClient = {
  fetchCloses: () => Promise.reject(new ClientError('offline', 'No source of stock prices')),
};

const UNREACHABLE_BANK_CLIENT: BankClient = {
  maxWindowSeconds: 2_682_000,
  client: () => Promise.reject(new ClientError('offline', 'No source of bank operations')),
  operations: () => Promise.reject(new ClientError('offline', 'No source of bank operations')),
};

const NO_BANKS: Banks = {
  clients: { monobank: UNREACHABLE_BANK_CLIENT },
  secrets: {
    unavailable: () => 'no-encryption',
    has: () => false,
    read: () => null,
    write: () => {
      throw new Error('No store of secrets');
    },
    remove: () => {},
  },
};

export function createServices(
  db: DrizzleDB,
  client: RatesClient,
  now: () => Date = () => new Date(),
  chooseSavePath: ChooseSavePath = () => Promise.resolve(null),
  chooseFolder: ChooseFolder = () => Promise.resolve(null),
  pricesClient: StockPricesClient = UNREACHABLE_PRICES_CLIENT,
  takeSnapshot: () => void = () => {},
  banks: Banks = NO_BANKS,
) {
  const proposalOptions = new ProposalOptions(db);
  const transact: Transact = (work) => proposalOptions.changing(work);
  const keeping = <T extends TableSource>(table: T, source: OptionSource) =>
    proposalOptions.keeping(new DrizzleRepository(db, table), source);
  const fileService = new FileService(chooseSavePath);
  const versionStore = new VersionStore(
    new DrizzleRepository(db, versions),
    new DrizzleReadRepository(db, versionsView),
    now,
  );
  const currencyRepo = new DrizzleRepository(db, currencies);
  const currencyService = new CurrencyService(currencyRepo);
  const rateService = new RateService(
    new DrizzleRepository(db, rates),
    currencyRepo,
    new DrizzleRepository(db, rateSyncs),
    client,
    now,
  );
  const cryptoCurrencyService = new CryptoCurrencyService(
    new CryptoCurrencyStore(
      new DrizzleRepository(db, cryptoCurrencies),
      new DrizzleReadRepository(db, cryptoCurrenciesView),
    ),
    currencyService,
    now,
  );
  const institutionService = new InstitutionService(keeping(institutions, 'names'), now);
  const accountService = new AccountService(
    keeping(accounts, 'accounts'),
    new DrizzleRepository(db, accountStartBalances),
    institutionService,
    currencyService,
    transact,
    now,
  );
  const cardService = new CardService(new DrizzleRepository(db, cards), accountService, currencyService, now);
  accountService.setCardsSource((id) => cardService.cardsOf(id).map((card) => card.currency));
  const categoryService = new CategoryService(keeping(categories, 'names'));
  const incomeCategoryService = new IncomeCategoryService(
    keeping(incomeCategories, 'names'),
    new DrizzleRepository(db, incomeCategoryTaxes),
    now,
  );
  const incomeRepo = keeping(incomes, 'records');
  const incomeService = new IncomeService(
    incomeRepo,
    new DrizzleReadRepository(db, incomesView),
    new DrizzleRepository(db, incomesConverted),
    incomeCategoryService,
    accountService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(incomeService);
  const stockService = new StockService(new DrizzleRepository(db, stocks), currencyService, now);
  const stockPriceService = new StockPriceService(
    new DrizzleRepository(db, stockPrices),
    new DrizzleRepository(db, stockPriceSyncs),
    stockService,
    pricesClient,
    now,
  );
  const dividendRepo = keeping(dividends, 'records');
  const dividendService = new DividendService(
    dividendRepo,
    new DrizzleReadRepository(db, dividendsView),
    new DrizzleRepository(db, dividendsConverted),
    institutionService,
    stockService,
    accountService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(dividendService);
  institutionService.addRecordsSource('broker', (id) => dividendService.hasBroker(id));
  const investmentRepo = keeping(investments, 'records');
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
  stockPriceService.setRecords(investmentService);
  investmentService.onWritten(() => stockPriceService.syncIfNeeded());
  institutionService.addRecordsSource('broker', (id) => investmentService.hasBroker(id));
  const cryptoInvestmentRepo = keeping(cryptoInvestments, 'records');
  const cryptoInvestmentService = new CryptoInvestmentService(
    cryptoInvestmentRepo,
    new DrizzleReadRepository(db, cryptoInvestmentsView),
    new DrizzleRepository(db, cryptoInvestmentsConverted),
    institutionService,
    cryptoCurrencyService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(cryptoInvestmentService);
  institutionService.addRecordsSource('exchange', (id) => cryptoInvestmentService.hasExchange(id));
  cryptoCurrencyService.setQuantitiesSource((date) => cryptoInvestmentService.quantitiesAt(date));
  const countryService = new CatalogService(new DrizzleRepository(db, countries));
  const timeZoneService = new TimeZoneService(
    new DrizzleReadRepository(db, timeZones),
    new DrizzleReadRepository(db, countries),
    now,
  );
  const taxRepo = keeping(taxes, 'records');
  const taxService = new TaxService(
    taxRepo,
    new DrizzleReadRepository(db, taxesView),
    new DrizzleRepository(db, taxesConverted),
    countryService,
    accountService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(taxService);
  const commissionRepo = keeping(commissions, 'records');
  const commissionService = new CommissionService(
    commissionRepo,
    new DrizzleReadRepository(db, commissionsView),
    new DrizzleRepository(db, commissionsConverted),
    institutionService,
    accountService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(commissionService);
  institutionService.addRecordsSource('bank', (id) => commissionService.hasInstitution(id, ['atm', 'banking']));
  institutionService.addRecordsSource('broker', (id) => commissionService.hasInstitution(id, ['broker']));
  const expenseRepo = keeping(expenses, 'expenses');
  const expenseViewRepo = new DrizzleReadRepository(db, expensesView);
  const expenseService = new ExpenseService(
    expenseRepo,
    expenseViewRepo,
    new DrizzleRepository(db, expensesConverted),
    categoryService,
    accountService,
    rateService,
    currencyService,
    now,
  );
  rateService.addRecordsSource(expenseService);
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
  const transferSideRepo = keeping(transferSides, 'transfer_sides');
  const transferSideService = new TransferSideService(
    transferSideRepo,
    new DrizzleReadRepository(db, transferSidesView),
    new DrizzleRepository(db, transferSidesConverted),
    accountService,
    rateService,
    currencyService,
    now,
  );
  const transferService = new TransferService(
    new TransferStore(
      keeping(transfers, 'transfers'),
      new DrizzleReadRepository(db, transfersFlatView),
      transferSideService,
      transact,
    ),
    new DrizzleReadRepository(db, transfersView),
    transferSideService,
    accountService,
    currencyService,
    rateService,
    transact,
    now,
  );
  rateService.addRecordsSource(transferSideService);
  accountService.setTransfersSource((id) => transferService.countOf(id));
  const statementImportRepo = new DrizzleRepository(db, statementImports);
  const statementService = new StatementService(
    new DrizzleRepository(db, statements),
    statementImportRepo,
    new DrizzleRepository(db, statementTransactions),
    now,
  );
  const transactionOrder = new TransactionOrder(db, transact);
  const transactionRepo = new ListingRepository(
    keeping(transactions, 'transactions'),
    new DrizzleReadRepository(db, transactionsOrderedView) as unknown as ReadRepository<
      typeof transactions.$inferSelect
    >,
  );
  const transactionService = new TransactionService(
    transactionRepo,
    overOptions(new DrizzleReadRepository(db, transactionsView), proposalOptions),
    new DrizzleReadRepository(db, transactionsPlainView),
    proposalOptions,
    new DrizzleRepository(db, transactionsConverted),
    accountService,
    cardService,
    institutionService,
    statementService,
    rateService,
    currencyService,
    timeZoneService,
    transact,
    transactionOrder,
    now,
  );
  rateService.addRecordsSource(transactionService);
  for (const records of [
    expenseService,
    incomeService,
    taxService,
    commissionService,
    dividendService,
    investmentService,
    cryptoInvestmentService,
  ])
    records.setTransactionsSource((ids) => transactionService.descriptions(ids));
  const statementImportService = new StatementImportService(
    new StatementImportStore(statementImportRepo, new DrizzleReadRepository(db, statementImportsView)),
    accountService,
    statementService,
    transactionService,
    transact,
    transactionOrder,
    now,
  );
  const statementFormatService = new StatementFormatService(
    new DrizzleRepository(db, statementFormats),
    institutionService,
    accountService,
    cardService,
    timeZoneService,
    fileService,
    transact,
    versionStore,
    now,
  );
  transactionService.setFormatsSource((id) => statementFormatService.markUsed(id));
  accountService.setStatementImportsSource({
    countOf: (accountId) => statementService.importIdsOf({ accountIds: [accountId] }).length,
    removeEmpty: () => statementImportService.removeEmpty(),
  });
  currencyService.onDefaultAdded(() => void rateService.syncAll());
  const feeService = new FeeService(
    {
      commissions: commissionService,
      taxes: taxService,
      incomes: incomeService,
      transfers: transferService,
      investments: investmentService,
      crypto_investments: cryptoInvestmentService,
      dividends: dividendService,
      incomeCategories: incomeCategoryService,
      stocks: stockService,
      cryptoCurrencies: cryptoCurrencyService,
      accounts: accountService,
      rates: rateService,
    },
    {
      commissions: new DrizzleReadRepository(db, commissionsView),
      taxes: new DrizzleReadRepository(db, taxesView),
    },
  );
  const debtRecordRepo = keeping(debtRecords, 'records');
  const debtService = new DebtService(
    new DrizzleRepository(db, debts),
    new DrizzleReadRepository(db, debtRecords),
    currencyService,
    rateService,
    transact,
    now,
  );
  const debtRecordService = new DebtRecordService(
    debtRecordRepo,
    new DrizzleReadRepository(db, debtRecordsView),
    new DrizzleRepository(db, debtRecordsConverted),
    debtService,
    accountService,
    rateService,
    currencyService,
    transact,
    now,
  );
  rateService.addRecordsSource(debtRecordService);
  debtService.setTransactionsSource((ids) => transactionService.descriptions(ids));
  debtRecordService.setTransactionsSource((ids) => transactionService.descriptions(ids));
  const refundService = new RefundService(
    {
      expenses: expenseService,
      incomes: incomeService,
      dividends: dividendService,
      commissions: commissionService,
      taxes: taxService,
    },
    { categories: categoryService, incomeCategories: incomeCategoryService, stocks: stockService },
  );
  const transactionLinkService = new TransactionLinkService(
    {
      expenses: expenseService,
      incomes: incomeService,
      taxes: taxService,
      commissions: commissionService,
      dividends: dividendService,
      transfers: transferService,
      investments: investmentService,
      crypto_investments: cryptoInvestmentService,
      debt_records: debtRecordService,
    },
    transactionService,
    new DrizzleReadRepository(db, transactionRecordsView),
    {
      categories: categoryService,
      incomeCategories: incomeCategoryService,
      stocks: stockService,
      cryptoCurrencies: cryptoCurrencyService,
      accounts: accountService,
    },
    refundService,
    feeService,
    transact,
  );
  const ruleService = new RuleService(
    new RuleStore(
      keeping(rules, 'rules'),
      new DrizzleRepository(db, ruleConditions),
      keeping(ruleResults, 'rule_results'),
      keeping(ruleCategories, 'rule_results'),
      new DrizzleRepository(db, rulePeriods),
      overOptions(new DrizzleReadRepository(db, rulesView), proposalOptions),
      new DrizzleReadRepository(db, rulesWithConditionsView),
      transact,
    ),
    new DrizzleReadRepository(db, rulesWithConditionsView),
    new DrizzleReadRepository(db, ruleResultLabelsView),
    categoryService,
    incomeCategoryService,
    institutionService,
    accountService,
    transactionService,
    fileService,
    transact,
    versionStore,
    now,
  );
  const approvalService = new ApprovalService(
    new DrizzleRepository(db, approvals),
    new DrizzleRepository(db, approvalItems),
    transactionService,
    transactionLinkService,
    transact,
    now,
  );
  const proposalService = new ProposalService(
    keeping(proposalCandidates, 'candidates'),
    overOptions(new DrizzleReadRepository(db, transactionProposalKindsView), proposalOptions),
    proposalOptions,
    new DrizzleReadRepository(db, transactions),
    ruleService,
    transactionService,
    transactionLinkService,
    statementService,
    rateService,
    accountService,
    currencyService,
    approvalService,
    {
      rows: keeping(transactionReviews, 'reviews'),
      open: new DrizzleReadRepository(db, openReviewsView),
      fits: new DrizzleReadRepository(db, vacationFitsView),
    },
    expenseService,
    debtService,
    transact,
  );
  const taxesDueService = new TaxesDueService(
    new DrizzleReadRepository(db, incomesView),
    new DrizzleReadRepository(db, taxesView),
    incomeCategoryService,
    feeService,
    now,
  );
  const incomeReportService = new IncomeReportService(
    new DrizzleReadRepository(db, incomesView),
    new DrizzleReadRepository(db, dividendsView),
    incomeCategoryService,
    stockService,
    currencyService,
    feeService,
  );
  const accountBalanceService = new AccountBalanceService(
    accountService,
    new DrizzleReadRepository(db, transactions),
    rateService,
  );
  const balanceCheckService = new BalanceCheckService(
    accountBalanceService,
    new DrizzleReadRepository(db, balances),
    accountService,
    new DrizzleReadRepository(db, statements),
    new DrizzleReadRepository(db, statementImports),
    now,
  );
  const portfolioService = new PortfolioValuationService(
    new DrizzleReadRepository(db, investmentsView),
    new DrizzleReadRepository(db, stockPrices),
    stockService,
    rateService,
  );
  const expenseReportService = new ExpenseReportService(expenseViewRepo, categoryService, currencyService);
  const taxFeeReportService = new TaxFeeReportService(
    new DrizzleReadRepository(db, taxesView),
    new DrizzleReadRepository(db, commissionsView),
    currencyService,
    feeService,
    institutionService,
    accountService,
    incomeReportService,
    taxesDueService,
  );
  const investmentReportService = new InvestmentReportService(
    new DrizzleReadRepository(db, investmentsView),
    new DrizzleReadRepository(db, dividendsView),
    portfolioService,
    feeService,
    stockService,
    institutionService,
    accountService,
    currencyService,
  );
  const bankConnectionService = new BankConnectionService(
    new DrizzleRepository(db, bankConnections),
    new DrizzleRepository(db, bankConnectionAccounts),
    new DrizzleReadRepository(db, transactions),
    new DrizzleReadRepository(db, statements),
    statementService,
    institutionService,
    accountService,
    cardService,
    transactionService,
    banks,
    transact,
    now,
  );
  const dataTransferService = new DataTransferService(
    {
      rates: rateService,
      categories: categoryService,
      incomeCategories: incomeCategoryService,
      cryptoCurrencies: cryptoCurrencyService,
      institutions: institutionService,
      accounts: accountService,
      cards: cardService,
      stocks: stockService,
      stockPrices: stockPriceService,
      expenses: expenseService,
      incomes: incomeService,
      dividends: dividendService,
      investments: investmentService,
      cryptoInvestments: cryptoInvestmentService,
      taxes: taxService,
      commissions: commissionService,
      balances: balanceService,
      transfers: transferService,
      debts: debtService,
      statements: statementImportService,
      transactions: transactionService,
    },
    statementFormatService,
    ruleService,
    approvalService,
    versionStore,
    chooseFolder,
    transact,
    takeSnapshot,
    bankConnectionService,
  );
  const cashFlowReportService = new CashFlowReportService(
    incomeReportService,
    taxFeeReportService,
    expenseReportService,
    investmentReportService,
    currencyService,
  );
  const capitalReportService = new CapitalReportService(
    accountBalanceService,
    portfolioService,
    taxesDueService,
    expenseReportService,
    incomeReportService,
    institutionService,
    currencyService,
    debtService,
  );
  return {
    countries: countryService,
    timeZones: timeZoneService,
    categories: categoryService,
    incomeCategories: incomeCategoryService,
    institutions: institutionService,
    stocks: stockService,
    stockPrices: stockPriceService,
    accounts: accountService,
    cards: cardService,
    currencies: currencyService,
    cryptoCurrencies: cryptoCurrencyService,
    rates: rateService,
    expenses: expenseService,
    incomes: incomeService,
    dividends: dividendService,
    investments: investmentService,
    cryptoInvestments: cryptoInvestmentService,
    taxes: taxService,
    commissions: commissionService,
    balances: balanceService,
    balanceChecks: balanceCheckService,
    transfers: transferService,
    debts: debtService,
    debtRecords: debtRecordService,
    statements: statementService,
    statementImports: statementImportService,
    statementFormats: statementFormatService,
    transactions: transactionService,
    fees: feeService,
    refunds: refundService,
    transactionLinks: transactionLinkService,
    rules: ruleService,
    proposals: proposalService,
    approvals: approvalService,
    transactionHistory: new TransactionHistoryService(transactionService, transactionLinkService, approvalService),
    taxesDue: taxesDueService,
    accountBalances: accountBalanceService,
    portfolio: portfolioService,
    years: new YearService(
      [
        expenseRepo,
        incomeRepo,
        dividendRepo,
        investmentRepo,
        cryptoInvestmentRepo,
        taxRepo,
        commissionRepo,
        balanceRepo,
        transferSideRepo,
        debtRecordRepo,
        transactionRepo,
      ],
      now,
      [taxRepo],
    ),
    expenseReports: expenseReportService,
    incomeReports: incomeReportService,
    taxFeeReports: taxFeeReportService,
    investmentReports: investmentReportService,
    cashFlowReports: cashFlowReportService,
    capitalReports: capitalReportService,
    comparisonReports: new ComparisonReportService(cashFlowReportService, capitalReportService, currencyService),
    debtReports: new DebtReportService(debtService, rateService, currencyService),
    versions: new VersionService(
      versionStore,
      { rules: ruleService, statement_formats: statementFormatService },
      fileService,
      transact,
    ),
    files: fileService,
    dataTransfer: dataTransferService,
    bankConnections: bankConnectionService,
  };
}

export type Services = ReturnType<typeof createServices>;

export function stopServices(services: Services): void {
  services.rates.stop();
  services.stockPrices.stop();
  services.bankConnections.stop();
}

export async function startServices(services: Services): Promise<void> {
  await services.rates.syncAll();
  await services.stockPrices.sync();
  await services.bankConnections.syncDue();
}
