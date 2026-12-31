import type { Result, Services } from '@services';

type RemoteReturningPromise<S, K extends PropertyKey> = {
  [M in K & keyof S]: S[M] extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never;
};

const REACHED_ONLY_FROM_APP_MENU = [] as const;
const SHARED_BY_REPORT_SERVICES_ONLY = [] as const;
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
  statementImports: ['list', 'get', 'choices', 'relations', 'export', 'updateCoverage', 'undoCounts', 'batchDelete'],
  statementFormats: ['list', 'all', 'get', 'create', 'update', 'batchDelete', 'exportFile', 'importFile'],
  versions: ['list', 'save', 'download', 'restore', 'delete'],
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
  bankConnections: [
    'state',
    'check',
    'connect',
    'accounts',
    'updateAccounts',
    'changeToken',
    'disconnect',
    'sync',
    'importFrom',
  ],
  files: ['saveCsv', 'savePng'],
  dataTransfer: REACHED_ONLY_FROM_APP_MENU,
  taxesDue: SHARED_BY_REPORT_SERVICES_ONLY,
  portfolio: SHARED_BY_REPORT_SERVICES_ONLY,
  accountBalances: SHARED_BY_REPORT_SERVICES_ONLY,
  debts: ['list', 'get', 'create', 'update', 'batchDelete', 'export', 'describe', 'records', 'close', 'reopen'],
  debtRecords: ['list', 'update', 'batchDelete'],
  backups: ['state', 'update', 'chooseFolder', 'runNow'],
  demo: ['state', 'open', 'openOwn', 'remove', 'dismissWelcome'],
  updates: ['state', 'check', 'setAutomatic', 'install', 'openReleaseNotes'],
  mcp: ['state', 'update'],
} as const satisfies { [N in keyof Reachable]: readonly (keyof Reachable[N])[] };

export type Reachable = Services & {
  backups: BackupChannels;
  demo: DemoChannels;
  updates: UpdateChannels;
  mcp: McpChannels;
};

type Methods = typeof methods;

export type ServiceName = keyof Methods;
export type MethodName = Methods[ServiceName][number];

type Unsubscribe = () => void;

export type Api = { [N in ServiceName]: RemoteReturningPromise<Reachable[N], Methods[N][number]> } & {
  onDataChanged(cb: () => void): Unsubscribe;
  onSyncChanged(cb: () => void): Unsubscribe;
  onPriceSyncChanged(cb: () => void): Unsubscribe;
  onPricesChanged(cb: () => void): Unsubscribe;
  onBackupFailed(cb: (message: string) => void): Unsubscribe;
  onDemoGenerating(cb: (generating: boolean) => void): Unsubscribe;
  onUpdateChanged(cb: (state: UpdateState) => void): Unsubscribe;
  onBankSyncChanged(cb: () => void): Unsubscribe;
  readonly platform: string;
};

type WholeNumberFrom1To100 = number;
type IsoTimestamp = string;

export type BackupScheduleSettings = {
  enabled: boolean;
  folder: string | null;
  frequency: 'daily' | 'weekly';
  keep: WholeNumberFrom1To100;
};

export type BackupScheduleState = BackupScheduleSettings & {
  last_backup: IsoTimestamp | null;
  last_attempt: { at: string; ok: boolean; message: string | null } | null;
};

export type BackupChannels = {
  state(): BackupScheduleState;
  update(patch: Partial<BackupScheduleSettings>): Result<BackupScheduleState>;
  chooseFolder(): Promise<Result<BackupScheduleState>>;
  runNow(): Result<BackupScheduleState>;
};

export type DemoChannels = {
  state(): { open: boolean; welcome: boolean };
  open(): Promise<Result<void>>;
  openOwn(): void;
  remove(): Result<void>;
  dismissWelcome(): void;
};

export type McpAccess = {
  rules: 'off' | 'read' | 'write';
  formats: 'off' | 'read' | 'write';
  records: 'off' | 'read' | 'write';
  tables: 'off' | 'read';
  reports: 'off' | 'read';
};

export type McpState = { access: McpAccess; config: string; config_file: string };

export type McpChannels = {
  state(): McpState;
  update(patch: Partial<McpAccess>): Result<McpState>;
};

export type UpdateStatus = 'not-packaged' | 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'failed';

export type UpdateState = {
  version: string;
  automatic: boolean;
  status: UpdateStatus;
  available: string | null;
  percent: number | null;
  failure: string | null;
  installs: 'restart' | 'installer';
};

export type UpdateChannels = {
  state(): UpdateState;
  check(): UpdateState;
  setAutomatic(on: boolean): UpdateState;
  install(): void;
  openReleaseNotes(): void;
};

export const UPDATE_CHANGED = 'update-changed';

export const DEMO_GENERATING = 'demo-generating';

export const BACKUP_FAILED = 'backup-failed';

export const DATA_CHANGED = 'data-changed';

export const SYNC_CHANGED = 'sync-changed';

export const PRICE_SYNC_CHANGED = 'price-sync-changed';

export const PRICES_CHANGED = 'prices-changed';

export const BANK_SYNC_CHANGED = 'bank-sync-changed';
