import type { Result, Services } from '@services';

/** Service methods as the renderer calls them: same arguments, the result in a promise. */
type Remote<S, K extends PropertyKey> = {
  [M in K & keyof S]: S[M] extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never;
};

const crud = [
  'list',
  'create',
  'update',
  'batchUpdate',
  'batchValues',
  'batchDelete',
  'export',
  'describe',
  'filledColumns',
] as const;

/** Service methods the renderer may call; each gets the channel `service:method`. Nothing else is reachable. */
export const methods = {
  categories: [...crud, 'choices', 'randomColor', 'relations'],
  incomeCategories: [...crud, 'choices', 'randomColor', 'relations', 'taxes', 'setTaxes'],
  institutions: [
    'list',
    'create',
    'update',
    'batchDelete',
    'export',
    'describe',
    'filledColumns',
    'choices',
    'relations',
  ],
  stocks: [...crud, 'choices', 'relations'],
  stockPrices: [...crud, 'options', 'syncStatus', 'sync', 'resync'],
  accounts: [...crud, 'choices', 'relations'],
  cards: [...crud, 'choices', 'cardsOf'],
  expenses: [...crud, 'originalCurrencies', 'options'],
  incomes: [...crud, 'originalCurrencies', 'options'],
  dividends: [...crud, 'originalCurrencies', 'options'],
  investments: [...crud, 'originalCurrencies', 'options'],
  cryptoInvestments: [...crud, 'originalCurrencies', 'options'],
  taxes: [...crud, 'originalCurrencies', 'options'],
  commissions: [...crud, 'originalCurrencies', 'options'],
  balances: [...crud, 'originalCurrencies', 'options'],
  balanceChecks: ['list', 'export', 'details', 'gaps'],
  transfers: [...crud, 'originalCurrencies', 'options', 'candidates', 'merge', 'split'],
  // A transaction comes only from an import, and a statement import only from the import of a statement.
  transactions: [
    'list',
    'relations',
    'importStatement',
    'statementDates',
    'statementAmounts',
    'export',
    'batchDelete',
    'describe',
    'filledColumns',
    'options',
    'originalCurrencies',
    'statusCounts',
    'ignore',
    'restore',
  ],
  statements: [],
  statementImports: ['list', 'get', 'choices', 'relations', 'export', 'updatePeriod', 'undoCounts', 'batchDelete'],
  statementFormats: ['list', 'all', 'get', 'create', 'update', 'batchDelete', 'exportFile', 'importFile'],
  fees: ['of', 'candidates', 'records', 'link', 'unlink', 'counts'],
  refunds: ['of', 'candidates', 'link', 'unlink'],
  transactionLinks: ['records', 'defaults', 'create', 'split', 'of'],
  proposals: ['of', 'shared', 'approve', 'batchApprove', 'saveRule'],
  approvals: ['undoCounts', 'undo', 'of', 'ruleChoices'],
  transactionHistory: ['of'],
  rules: [
    'list',
    'get',
    'conditionFields',
    'conditionDraft',
    'similar',
    'create',
    'update',
    'delete',
    'batchDelete',
    'exportFile',
    'importFile',
  ],
  countries: ['list'],
  timeZones: ['choices', 'local'],
  currencies: ['list', 'defaultCodes', 'favorite', 'unfavorite', 'moveUp', 'moveDown'],
  cryptoCurrencies: [
    'list',
    'create',
    'update',
    'batchDelete',
    'export',
    'describe',
    'filledColumns',
    'relations',
    'choices',
  ],
  rates: [...crud, 'currencies', 'syncStatus', 'syncAll', 'resync', 'summary'],
  years: ['list'],
  expenseReports: [
    'summary',
    'monthlySummary',
    'monthlyTimeline',
    'currencyMix',
    'topExpenses',
    'history',
    'categoryHistory',
    'comparison',
  ],
  incomeReports: [
    'summary',
    'monthlySummary',
    'monthlyTimeline',
    'currencyMix',
    'topIncomes',
    'history',
    'categoryHistory',
  ],
  taxFeeReports: [
    'summary',
    'monthlyTimeline',
    'taxesByCountry',
    'bankCommissions',
    'topTaxes',
    'topCommissions',
    'topHiddenFees',
    'history',
    'trends',
  ],
  investmentReports: [
    'summary',
    'holdings',
    'monthlyTimeline',
    'currencyMix',
    'commissions',
    'dividends',
    'history',
    'trends',
    'allTime',
  ],
  cashFlowReports: ['summary', 'monthlyTimeline', 'history', 'trends'],
  capitalReports: ['summary', 'accounts', 'monthlyTimeline', 'runwayScenarios', 'history', 'trends'],
  comparisonReports: ['cashFlow', 'capital'],
  debtReports: ['summary', 'monthlyTimeline', 'openDebts', 'closedDebts', 'history', 'trends'],
  files: ['saveCsv', 'savePng'],
  // Reached only from the app menu, in the main process.
  dataTransfer: [],
  // Shared calculations of the reports: each report service exposes what it needs.
  taxesDue: [],
  portfolio: [],
  accountBalances: [],
  debts: ['list', 'get', 'create', 'update', 'batchDelete', 'export', 'describe', 'records', 'close', 'reopen'],
  // A debt record is made only of a transaction, through `transactionLinks`.
  debtRecords: ['list', 'update', 'batchDelete'],
  // The scheduled backups of the main process, not a service: main passes them to the handlers.
  backups: ['state', 'update', 'chooseFolder', 'runNow'],
  // The demo database of the main process, not a service: main passes it to the handlers.
  demo: ['state', 'open', 'openOwn', 'remove', 'dismissWelcome'],
} as const satisfies { [N in keyof Reachable]: readonly (keyof Reachable[N])[] };

/** What the handlers reach: the services, and the scheduled backups and the demo of the main process. */
export type Reachable = Services & { backups: BackupChannels; demo: DemoChannels };

type Methods = typeof methods;

export type ServiceName = keyof Methods;
export type MethodName = Methods[ServiceName][number];

/** What the preload exposes as `window.api`. */
export type Api = { [N in ServiceName]: Remote<Reachable[N], Methods[N][number]> } & {
  /** Calls `cb` whenever rates written in the background may have changed converted amounts; returns unsubscribe. */
  onDataChanged(cb: () => void): () => void;
  /** Calls `cb` whenever a rate download starts or ends, so `rates.syncStatus` changed; returns unsubscribe. */
  onSyncChanged(cb: () => void): () => void;
  /** Calls `cb` whenever a price download starts or ends, so `stockPrices.syncStatus` changed; returns unsubscribe. */
  onPriceSyncChanged(cb: () => void): () => void;
  /** Calls `cb` whenever prices written in the background changed the stored prices; returns unsubscribe. */
  onPricesChanged(cb: () => void): () => void;
  /** Calls `cb` with the reason of each failed scheduled backup; returns unsubscribe. */
  onBackupFailed(cb: (message: string) => void): () => void;
  /** Calls `cb` with true when the generation of the demo starts and false when it ends; returns unsubscribe. */
  onDemoGenerating(cb: (generating: boolean) => void): () => void;
  /** The host operating system (`process.platform`), used for platform-specific window chrome. */
  readonly platform: string;
};

/** The settings of the scheduled backups, kept in `settings.json` on the computer. */
export type BackupScheduleSettings = {
  enabled: boolean;
  folder: string | null;
  frequency: 'daily' | 'weekly';
  /** How many scheduled backups stay, 1 to 100. */
  keep: number;
};

/** The settings of the scheduled backups with the last backup and the last attempt. */
export type BackupScheduleState = BackupScheduleSettings & {
  /** ISO time of the last backup that succeeded. */
  last_backup: string | null;
  last_attempt: { at: string; ok: boolean; message: string | null } | null;
};

/** The channels of the scheduled backups, which main builds of `BackupSchedule` and the system folder dialog. */
export type BackupChannels = {
  state(): BackupScheduleState;
  update(patch: Partial<BackupScheduleSettings>): Result<BackupScheduleState>;
  /** Asks for the folder with the system folder dialog, then sets it; a cancelled dialog changes nothing. */
  chooseFolder(): Promise<Result<BackupScheduleState>>;
  runNow(): Result<BackupScheduleState>;
};

/** The channels of the demo database, which main builds of `DemoDatabase`. */
export type DemoChannels = {
  /** Whether the app is on the demo, and whether the welcome question of a new database waits for an answer. */
  state(): { open: boolean; welcome: boolean };
  /** Opens the demo as File → Open Demo does: generated first when there is none. */
  open(): Promise<Result<void>>;
  /** Puts the app on the own database; the demo stays. */
  openOwn(): void;
  /** Deletes the demo and puts the app on the own database. */
  remove(): Result<void>;
  /** Answers the welcome question with the own data: it never shows again. */
  dismissWelcome(): void;
};

/** Event sent to the renderer when the generation of the demo starts (true) and ends (false). */
export const DEMO_GENERATING = 'demo-generating';

/** Event sent to the renderer with the reason of a failed scheduled backup. */
export const BACKUP_FAILED = 'backup-failed';

/** Event sent to the renderer when rates written in the background may have changed converted amounts. */
export const DATA_CHANGED = 'data-changed';

/** Event sent to the renderer when a rate download starts or ends. */
export const SYNC_CHANGED = 'sync-changed';

/** Event sent to the renderer when a price download starts or ends. */
export const PRICE_SYNC_CHANGED = 'price-sync-changed';

/** Event sent to the renderer when prices written in the background changed the stored prices. */
export const PRICES_CHANGED = 'prices-changed';
