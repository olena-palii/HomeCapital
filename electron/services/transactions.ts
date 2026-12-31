import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { columnsNamed, proposalOf, rowOrders } from '@db';
import type { ProposalOption, ProposalOptions, ReviewReason } from '@db';
import type {
  ApprovalSource,
  FilterOptions,
  OneOfSpec,
  Origin,
  ProposalLevel,
  RuleAction,
  RuleTable,
  RateMatch,
  ReadRepository,
  Relation,
  RowOrder,
  Repository,
  SortSpec,
  TransactionOrder,
  TransactionStatus,
  transactions,
} from '@db';
import {
  BooleanField,
  ConvertedService,
  CurrencyCodeField,
  DateField,
  Field,
  SignedNumberField,
  StringField,
  earliestRecordDate,
  errorFutureDate,
  errorFutureTime,
  errorNotFound,
  errorRequired,
  errorRowOrder,
  localDate,
  errorUnrecognized,
  errorUnsupportedCurrency,
  guessDateFormat,
  guessNumberFormat,
  importCell,
  inTransaction,
  readDate,
  readNumber,
  readTime,
  readTimeAfterDate,
  toUtc,
  DEFAULT_DATE_FORMAT,
  DEFAULT_NUMBER_FORMAT,
} from './core';
import type {
  AmountRangeFilter,
  BatchDeleteResult,
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  DeleteResult,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  Formats,
  ImportOptions,
  ImportResult,
  Issue,
  ListSummary,
  Result,
  ServiceDescription,
  TableSelection,
  Transact,
  WriteCounts,
} from './core';
import type { AccountChoice, AccountDto, AccountService } from './accounts';
import { accountsByNumber, numberKey } from './accounts';
import type { CardChoice, CardService } from './cards';
import {
  ACCOUNT_ID_CELL,
  AccountIdCellField,
  accountColumnFormatter,
  accountCurrencyIssue,
  accountOfCell,
  accountSearch,
  accountInstitution,
  noAccountCell,
  sortByAccount,
  withAccountColumns,
  withAccountIdCells,
  withoutAddedColumns,
} from './record-accounts';
import type { AccountColumn, RecordAccountColumns } from './record-accounts';
import { errorStepAccount, takesOtherSide } from './institutions';
import type { InstitutionService } from './institutions';
import { UTC, errorTimeZone } from './time-zones';
import type { TimeZoneService } from './time-zones';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import { errorPeriodOrder } from './statements';
import type {
  StatementChanges,
  StatementHistoryEntry,
  StatementOperation,
  StatementService,
  StatementWrite,
} from './statements';

export type TransactionDto = InferSelectModel<typeof transactions>;
export type TransactionInsert = InferInsertModel<typeof transactions>;
export type TransactionField = keyof TransactionDto;

const addedHeader = (name: string) => `\u0000${name}`;

const CURRENCY_CELL = addedHeader('currency');

const TIME_CELL = addedHeader('time');

const POSITION_CELL = addedHeader('position');

export const errorCurrencyRequired = 'Currency is required';
export const errorAccountNumberDigits = 'Account number needs four digits';
export const errorAccountRequired = 'Account is required';
export const errorEmptyStatementPeriod =
  'Statement From and Statement To are required for a statement without transactions';
export const errorQuantityRequired = 'Quantity is required';
export const errorQuantityZero = 'Quantity cannot be 0';
export const errorAssetRequired = 'Asset is required';
export const errorCommissionCurrency = (commission: string, amount: string) =>
  `Commission in ${commission} cannot be taken out of an amount in ${amount}`;
export const errorCommissionLarger = (commission: number, amount: number) =>
  `Commission of ${commission} is larger than the amount of ${amount}`;
export const errorCommissionPayer = (step: string) =>
  `Step "${step}": Commission paid by must be This account or The other side`;
export const errorStepAccountGone = (step: string) => `Step "${step}": the account no longer exists`;
export const errorSeveralAccounts = (lastFour: string) => `Several accounts end with ${lastFour}`;
export const errorAccountNumberNotFound = (cell: string) => `Account "${cell}" not found`;
export const errorCardNumberDigits = 'Card number needs four digits';
export const errorSeveralCards = (lastFour: string) => `Several cards end with ${lastFour}`;
export const errorCardNotFound = (cell: string) => `Card "${cell}" not found`;
export const errorCardOfFileAccount = 'Card must belong to the account of the file';
export const errorPeriod = 'Period must include every transaction of the file';
export const errorPeriodDate = 'Period must be YYYY-MM-DD dates';
export const errorAccountOfInstitution = 'Account is not of the institution';
export const CALCULATED_FIELDS = {
  original_amount: 'Amount',
  bank_commission_amount: 'Commission',
  bank_quantity: 'Quantity',
  bank_price: 'Price',
  bank_original_amount: 'Bank original amount',
  bank_exchange_rate: 'Exchange rate',
  bank_balance_after: 'Balance after',
  bank_counterparty_amount: 'Counterparty amount',
} as const;

export type CalculatedField = keyof typeof CALCULATED_FIELDS;

const calculatedFieldKeys = Object.keys(CALCULATED_FIELDS) as CalculatedField[];

export const isCalculatedField = (key: string): key is CalculatedField =>
  (calculatedFieldKeys as string[]).includes(key);

export const errorNotCalculated = (field: CalculatedField, reason: string) =>
  `${CALCULATED_FIELDS[field]} cannot be calculated: ${reason}`;
export const errorWithCurrency = (amount: string, currency: string) =>
  `${readableName(currency)} must be set with ${readableName(amount)}`;

function readableName(key: string): string {
  const text = key.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const MATCH_NOTHING_IDS = [0];

const idFilter = (ids: number[]) => ({ column: 'id' as const, values: ids.length > 0 ? ids : MATCH_NOTHING_IDS });

const NOT_READ = '';

const EVERY_ROW_PAGE_SIZE = Number.MAX_SAFE_INTEGER;

class TimeField extends Field {
  constructor(private readonly name: string) {
    const schema = z.string().regex(/^\d{2}:\d{2}:\d{2}$/);
    super(schema, schema.optional());
  }

  schemaImport(formats: Formats): z.ZodType {
    void formats;
    const read = (v: unknown) => {
      if (typeof v !== 'string' || !v.trim()) return undefined;
      return readTime(v) ?? v;
    };
    const schema = z
      .string()
      .regex(/^\d{2}:\d{2}:\d{2}$/, { error: (i) => errorUnrecognized(this.name, i.input, 'time') });
    return z.preprocess(read, this.isOptional ? schema.optional() : schema);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

const STATEMENT_DECIMALS_SCALE = 1e8;

const withoutFloatError = (sum: number) => Math.round(sum * STATEMENT_DECIMALS_SCALE) / STATEMENT_DECIMALS_SCALE;

const SAME_NUMBER_TOLERANCE = 1e-9;

const pushWithoutSpread = <T>(target: T[], items: Iterable<T>) => {
  for (const item of items) target.push(item);
};

const onlyOrOnlyActive = <T extends { status: string }>(matching: T[]): T | undefined => {
  const active = matching.filter((each) => each.status === 'active');
  return matching.length === 1 ? matching[0] : active.length === 1 ? active[0] : undefined;
};

const withoutNegativeZero = (amount: number) => amount || 0;

export const commissionPayers = ['this-account', 'other-side'] as const;
export type CommissionPayer = (typeof commissionPayers)[number];

function withoutCommission(amount: number, commission: number, payer: CommissionPayer): number | undefined {
  if (payer === 'this-account') return withoutFloatError(amount + Math.abs(commission));
  const left = withoutFloatError(amount - Math.abs(commission));
  return amount >= 0 && left < 0 ? undefined : left;
}

const COMMISSION_FIELDS = [
  'bank_commission_amount',
  'bank_commission_currency',
  'bank_commission_type',
  'bank_commission_description',
] as const;

export type StepCalculation = { multiply: string[]; divide?: string[]; sign?: 'invert' | 'absolute' };

const NOT_CALCULATED_PREFIX = addedHeader('not-calculated:');

const reasonNotCalculated = (cell: unknown): string | undefined =>
  typeof cell === 'string' && cell.startsWith(NOT_CALCULATED_PREFIX)
    ? cell.slice(NOT_CALCULATED_PREFIX.length)
    : undefined;

type Calculated = { amount: number } | { reason: string } | null;

function calculate(
  { multiply, divide = [], sign }: StepCalculation,
  field: CalculatedField,
  cellOf: (column: string) => string,
  format: Formats['numberFormat'],
): Calculated {
  const columns = [...multiply, ...divide];
  if (field !== 'original_amount' && columns.some((column) => cellOf(column) === '')) return null;
  const numbers = new Map<string, number>();
  for (const column of columns) {
    const cell = cellOf(column);
    if (cell === '') return { reason: `${column} is blank` };
    const number = readNumber(cell, format);
    if (number === undefined) return { reason: `${column} is not a number: ${cell}` };
    numbers.set(column, number);
  }
  const numberOf = (column: string) => numbers.get(column) as number;
  const zeroDivisor = divide.find((column) => numberOf(column) === 0);
  if (zeroDivisor !== undefined) return { reason: `${zeroDivisor} is 0` };
  const productOf = (factors: string[]) => factors.reduce((result, column) => result * numberOf(column), 1);
  const amount = productOf(multiply) / productOf(divide);
  const signed = sign === 'invert' ? -amount : sign === 'absolute' ? Math.abs(amount) : amount;
  return { amount: withoutNegativeZero(withoutFloatError(signed)) };
}

type AmountCell = { amount: number; currency?: string };

type ImportClock = { now: string; tomorrow: string };

class AmountWithCurrencyField extends Field {
  constructor(private readonly name: string) {
    const schema = z.number();
    super(schema, schema.optional());
  }

  schemaImport({ numberFormat }: Formats): z.ZodType {
    const read = (v: unknown): unknown => {
      if (typeof v !== 'string' || !v.trim()) return undefined;
      return readAmountCell(v.trim(), numberFormat) ?? v;
    };
    const schema = z.object(
      { amount: z.number(), currency: z.string().optional() },
      { error: (i) => reasonNotCalculated(i.input) ?? errorUnrecognized(this.name, i.input, 'number') },
    );
    return z.preprocess(read, this.isOptional ? schema.optional() : schema);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

class StatementNumberField extends SignedNumberField {
  constructor(private readonly key: CalculatedField) {
    super(key);
  }

  schemaImport({ numberFormat }: Formats): z.ZodType {
    const read = (v: unknown): unknown => {
      if (typeof v !== 'string' || !v.trim()) return undefined;
      return readNumber(v.trim(), numberFormat) ?? v;
    };
    const schema = z.number({
      error: (i) => {
        if (i.input === undefined) return errorRequired(this.key);
        return reasonNotCalculated(i.input) ?? errorUnrecognized(this.key, i.input, 'number');
      },
    });
    return z.preprocess(read, this.isOptional ? schema.optional() : schema);
  }
}

function readAmountCell(trimmedText: string, format: Formats['numberFormat']): AmountCell | undefined {
  const match = /^(?:([A-Za-z]{3})\s*)?([^A-Za-z]+?(?:\d[eE][+-]?\d{1,2})?)(?:\s*([A-Za-z]{3}))?$/.exec(trimmedText);
  if (!match) return undefined;
  const [, before, number, after] = match;
  if (before && after) return undefined;
  const amount = readNumber(number.trim(), format) ?? readNumber(number.trim(), DEFAULT_NUMBER_FORMAT);
  if (amount === undefined) return undefined;
  const currency = (before ?? after)?.toUpperCase();
  return currency ? { amount, currency } : { amount };
}

const fields = (now: () => Date, currencyCodes: readonly string[]) =>
  ({
    date: new DateField('date', now).notBefore(earliestRecordDate),
    time: new TimeField('time').nullable(),
    original_amount: new StatementNumberField('original_amount'),
    original_currency: new CurrencyCodeField('original_currency', currencyCodes).optional(),
    account_id: new AccountIdCellField(),
    bank_description: new StringField('bank_description').nullable(),
    bank_transaction_id: new StringField('bank_transaction_id').nullable(),
    bank_variable_symbol: new StringField('bank_variable_symbol').nullable(),
    bank_constant_symbol: new StringField('bank_constant_symbol').nullable(),
    bank_specific_symbol: new StringField('bank_specific_symbol').nullable(),
    bank_reference: new StringField('bank_reference').nullable(),
    bank_status: new StringField('bank_status').nullable(),
    bank_direction: new StringField('bank_direction').nullable(),
    bank_transaction_type: new StringField('bank_transaction_type').nullable(),
    bank_counterparty: new StringField('bank_counterparty').nullable(),
    bank_counterparty_account: new StringField('bank_counterparty_account').nullable(),
    bank_original_amount: new StatementNumberField('bank_original_amount').nullable(),
    bank_original_currency: new CurrencyCodeField('bank_original_currency', currencyCodes).nullable(),
    bank_exchange_rate: new StatementNumberField('bank_exchange_rate').nullable(),
    bank_balance_after: new StatementNumberField('bank_balance_after').nullable(),
    bank_category: new StringField('bank_category').nullable(),
    bank_commission_amount: new AmountWithCurrencyField('bank_commission_amount').nullable(),
    bank_commission_currency: new CurrencyCodeField('bank_commission_currency', currencyCodes).nullable(),
    bank_commission_type: new StringField('bank_commission_type').nullable(),
    bank_commission_description: new StringField('bank_commission_description').nullable(),
    bank_counterparty_amount: new AmountWithCurrencyField('bank_counterparty_amount').nullable(),
    bank_counterparty_currency: new CurrencyCodeField('bank_counterparty_currency', currencyCodes).nullable(),
    bank_external_commission: new StringField('bank_external_commission').nullable(),
    bank_asset: new StringField('bank_asset').nullable(),
    bank_quantity: new StatementNumberField('bank_quantity').nullable(),
    bank_price: new StatementNumberField('bank_price').nullable(),
    ignored: new BooleanField('ignored').optional(),
  }) as const satisfies FieldsOf<
    Omit<TransactionDto, 'ignored_at' | 'utc_datetime' | 'statement_position'> & { ignored: boolean }
  >;

type Fields = ReturnType<typeof fields> & { amount_range: AmountRangeFilter };

const VALUE_COLUMNS = Object.keys(fields(() => new Date(), [])).filter((key) => key !== 'account_id');

export const STATEMENT_FIELDS = [
  ...Object.keys(fields(() => new Date(), [])).filter((key) => key !== 'ignored'),
  'card_number',
  'account_number',
];

const EXPORT_COLUMNS = [
  'date',
  'time',
  'institution',
  'account',
  'account_number',
  ...VALUE_COLUMNS.filter((key) => !['date', 'time'].includes(key)),
  'amount',
  'currency',
];

const ROW_ACCOUNT_FIELDS = ['account_id', 'card_number', 'account_number'];

const FILE_ACCOUNT_COLUMNS: readonly AccountColumn[] = ['institution', 'account', 'account_number'];

export type TransactionFilters = {
  institution_id?: number[];
  flow?: ('in' | 'out')[];
  statement_import_id?: number[];
  operation?: StatementOperation[];
  status?: TransactionStatus[];
  id?: number[];
  proposal?: (RuleTable | 'refunds' | 'ignore')[];
  level?: ProposalLevel[];
  approval_id?: number[];
  approval_rule_id?: number[];
  approval_source?: ApprovalSource[];
  approval_date?: { from?: string; to?: string };
};

export type ApprovalMark = { source: ApprovalSource; edited: boolean };

export type ApprovalColumns = { approval_source: ApprovalSource | null; approval_edited: boolean };

export type TransactionProposal = {
  action: RuleAction | null;
  table: RuleTable | null;
  label: string | null;
  level: ProposalLevel;
};

const PROPOSAL_COLUMNS = ['proposal_action', 'proposal_table', 'proposal_label', 'proposal_level'] as const;

export type ApprovedSource = (filter: {
  approvalIds?: number[];
  ruleIds?: number[];
  source?: ApprovalSource;
}) => number[];

type TransactionSelectionFilter = FilterDtoOf<Fields> & TransactionFilters;

export type TransactionSummary = { in: ListSummary; out: ListSummary };

type TransactionDirection = 'in' | 'out';

export type TransactionStatusColumns = {
  records: number;
  linked_amount: number;
  status: TransactionStatus;
  status_at: number | null;
};

export type TransactionReviewColumn = { review: ReviewReason | null };

export type TransactionOrderColumns = { sequence: number };

export type TransactionRecordsSource = {
  counts: (ids: number[]) => Relation[];
  added: (ids: number[]) => { transaction_id: number; adds: number; created_at: number }[];
};

export type TransactionListRow = TransactionDto &
  Omit<ConvertedColumns, 'rate_match' | 'transaction_sequence'> & {
    rate_match: RateMatch | null;
  } & RecordAccountColumns &
  TransactionStatusColumns &
  TransactionReviewColumn &
  TransactionOrderColumns;

export type TransactionViewRow = TransactionListRow & {
  direction: TransactionDirection;
  proposal_action: RuleAction | null;
  proposal_table: RuleTable | null;
  proposal_label: string | null;
  proposal_level: ProposalLevel | null;
};

type TransactionList = ConvertedService<TransactionDto, TransactionInsert, Fields, never, TransactionSummary>['list'];
export type TransactionListOptions = Omit<NonNullable<Parameters<TransactionList>[0]>, 'sortBy'> &
  TransactionFilters & {
    sortBy?: keyof (TransactionDto & ConvertedColumns & TransactionStatusColumns & TransactionOrderColumns);
    withProposals?: boolean;
  };
export type TransactionListResult = Omit<ReturnType<TransactionList>, 'items'> & {
  items: (ReturnType<TransactionList>['items'][number] &
    RecordAccountColumns &
    TransactionStatusColumns &
    TransactionReviewColumn &
    TransactionOrderColumns &
    ApprovalColumns & { proposal: TransactionProposal | null })[];
};

export type TransactionPlainRow = Omit<TransactionViewRow, (typeof PROPOSAL_COLUMNS)[number]>;

function withoutProposals(
  full: ReadRepository<TransactionViewRow>,
  plain: ReadRepository<TransactionPlainRow>,
): ReadRepository<TransactionViewRow> {
  const by = (columns: readonly PropertyKey[]) =>
    (columns.some((column) => (PROPOSAL_COLUMNS as readonly PropertyKey[]).includes(column))
      ? full
      : plain) as unknown as ReadRepository<TransactionViewRow>;
  const from = (options: unknown) => by(columnsNamed(options));
  return {
    name: full.name,
    columns: full.columns,
    find: (filter) => by(Object.keys(filter)).find(filter),
    list: (options, total) => from(options).list(options, total),
    export: (options) => from(options).export(options),
    sum: (options) => from(options).sum(options),
    totals: (options) => from(options).totals(options),
    filled: (options) => from(options).filled(options),
    min: (column) => by([column]).min(column),
    max: (column) => by([column]).max(column),
    years: (column) => by([column]).years(column),
    distinct: (columns, options) => by([...columns, ...columnsNamed(options)]).distinct(columns, options),
  };
}

export type StatementStep = {
  name: string;
  rows: string[][];
  columns: Record<string, string>;
  amount_includes_commission?: boolean;
  commission_paid_by?: CommissionPayer;
  calculated?: Partial<Record<string, StepCalculation>>;
  positions?: number[];
};

export type StatementImportOptions = Omit<ImportOptions, 'columns'> & {
  institution_id: number;
  account_id?: number;
  card_id?: number;
  file_name: string;
  fetched?: boolean;
  period?: { from?: string; to?: string };
  format_id?: number;
  time_zone?: string;
  row_order?: RowOrder;
  file_rows?: string[][];
};

export type StepCounts = {
  name: string;
  imported: number;
  updated: number;
  changed: number;
  duplicates: number;
  failed: number;
};

export type AutoApproval = {
  approved: number;
  ignored: number;
  failed: number;
  approval_id: number | null;
};

export type StatementImportResult = ImportResult & {
  changed: number;
  changedRows: string[][];
  statement_import_id: number | null;
  steps: StepCounts[];
  auto_approved: AutoApproval | null;
  reviewed: number;
};

export type ImportHistoryEntry = Omit<StatementHistoryEntry, 'changes'> & {
  changes: { field: TransactionField; before: unknown; after: unknown }[];
};

export type StatementDates = { dateFormat: string; from: string; to: string };

export type TransactionChange = { before: TransactionDto; after: TransactionDto };

const secondsOfTime = (time: string): number => {
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
};

const sameSecond = (row: TransactionInsert, stored: TransactionDto): boolean =>
  typeof row.time === 'string' &&
  typeof stored.time === 'string' &&
  row.date === stored.date &&
  Math.abs(secondsOfTime(row.time) - secondsOfTime(stored.time)) <= 1;

const PERIOD_ISSUE: Issue = { field: 'period', message: errorPeriod };

export class TransactionService extends ConvertedService<
  TransactionDto,
  TransactionInsert,
  Fields,
  never,
  TransactionSummary
> {
  protected fields: Fields;
  protected duplicateKey = ['account_id', 'date', 'original_amount', 'original_currency', 'bank_description'] as const;
  protected duplicateDate = 'date' as const;
  protected searchColumns: TransactionField[] = [
    'date',
    'time',
    'original_currency',
    'bank_description',
    'bank_transaction_id',
    'bank_variable_symbol',
    'bank_constant_symbol',
    'bank_specific_symbol',
    'bank_reference',
    'bank_status',
    'bank_direction',
    'bank_counterparty',
    'bank_counterparty_account',
    'bank_original_currency',
    'bank_category',
    'bank_transaction_type',
    'bank_commission_currency',
    'bank_commission_description',
    'bank_commission_type',
    'bank_counterparty_currency',
    'bank_external_commission',
    'bank_asset',
  ];
  protected defaultSort = [{ column: 'sequence', order: 'desc' }] as unknown as SortSpec<TransactionDto>[];
  protected optionColumns: readonly TransactionField[] = ['bank_status'];

  protected get batchFields(): string[] {
    return [];
  }

  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  private readonly callWritten = new Set<number>();
  private readRows: TransactionInsert[] = [];
  private writtenRows: (StatementWrite & { account_id: number })[] = [];
  private fileRows: number[] | undefined;

  constructor(
    repository: Repository<TransactionDto, TransactionInsert>,
    proposalView: ReadRepository<TransactionViewRow>,
    plainRepository: ReadRepository<TransactionPlainRow>,
    private readonly proposalOptions: ProposalOptions,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly accounts: AccountService,
    private readonly cards: CardService,
    private readonly institutions: InstitutionService,
    private readonly statements: StatementService,
    rates: RateService,
    private readonly currencies: CurrencyService,
    private readonly timeZones: TimeZoneService,
    private readonly transact: Transact,
    private readonly order: TransactionOrder,
    now?: () => Date,
  ) {
    super(
      repository,
      withoutProposals(proposalView, plainRepository) as unknown as ReadRepository<TransactionDto & ConvertedColumns>,
      convertedRepository,
      rates,
      currencies,
      now,
    );
    this.fields = fields(this.now, [...this.catalogCodes()]) as Fields;
  }

  private markFormatUsed: (id: number) => void = () => undefined;

  setFormatsSource(markUsed: (id: number) => void): void {
    this.markFormatUsed = markUsed;
  }

  private catalogCodes(): Set<string> {
    return new Set(this.currencies.list({ size: EVERY_ROW_PAGE_SIZE }).items.map((currency) => currency.code));
  }

  private importLookups: {
    catalog: Set<string>;
    accounts: Map<number, AccountChoice>;
    clock: ImportClock;
    moments: Map<string, string>;
  } | null = null;

  private lookups() {
    return this.importLookups ?? this.freshLookups();
  }

  private freshLookups() {
    return {
      catalog: this.catalogCodes(),
      accounts: new Map(this.accounts.choices().map((account) => [account.id, account])),
      clock: this.clock(),
      moments: new Map<string, string>(),
    };
  }

  private clock(): ImportClock {
    const now = this.now();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { now: `${now.toISOString().slice(0, 19)}Z`, tomorrow: localDate(tomorrow) };
  }

  private momentOf(date: string, time: string, zone: string): string {
    const key = `${zone} ${date}T${time}`;
    const moments = this.importLookups?.moments;
    const known = moments?.get(key);
    if (known !== undefined) return known;
    const utc = toUtc(date, time, zone);
    const moment = `${utc.date}T${utc.time}Z`;
    moments?.set(key, moment);
    return moment;
  }

  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    const others = (fields: string[]) => fields.filter((field) => field !== 'account_id');
    return {
      ...description,
      importFields: {
        required: others(required),
        optional: [...FILE_ACCOUNT_COLUMNS, 'card_number', ...others(optional)],
      },
    };
  }

  importStatement(steps: StatementStep[], options: StatementImportOptions): Result<StatementImportResult> {
    const institution = this.institutions.get(options.institution_id);
    if (!institution)
      return { ok: false, issues: [{ field: 'institution_id', message: errorNotFound(options.institution_id) }] };
    const ofInstitution = this.accounts.choices().filter((account) => account.institution_id === institution.id);
    if (options.account_id !== undefined) {
      const account = this.accounts.get(options.account_id);
      if (!account) return { ok: false, issues: [{ field: 'account_id', message: errorNotFound(options.account_id) }] };
      if (account.institution_id !== institution.id)
        return { ok: false, issues: [{ field: 'account_id', message: errorAccountOfInstitution }] };
    }
    const fileCard =
      options.card_id === undefined ? undefined : this.cards.choices().find((c) => c.id === options.card_id);
    if (options.card_id !== undefined && fileCard?.account_id !== options.account_id)
      return { ok: false, issues: [{ field: 'card_id', message: errorCardOfFileAccount }] };
    if (options.time_zone !== undefined && !this.timeZones.has(options.time_zone))
      return { ok: false, issues: [{ field: 'time_zone', message: errorTimeZone }] };
    if (options.row_order !== undefined && !rowOrders.includes(options.row_order))
      return { ok: false, issues: [{ field: 'row_order', message: errorRowOrder }] };
    const unknownPayer = steps.find(
      (step) => step.commission_paid_by !== undefined && !commissionPayers.includes(step.commission_paid_by),
    );
    if (unknownPayer)
      return { ok: false, issues: [{ field: 'steps', message: errorCommissionPayer(unknownPayer.name) }] };
    const periodIssue = this.periodIssue(options.period);
    if (periodIssue) return { ok: false, issues: [periodIssue] };
    const read = steps.map((step) => {
      const [header = [], ...rows] = step.rows;
      const keys = header.map((h) => step.columns[h] ?? NOT_READ);
      const [setAt, cardAt, numberAt] = ['account_id', 'card_number', 'account_number'].map((key) => keys.indexOf(key));
      return { step, header, rows, keys, setAt, cardAt, numberAt };
    });
    const stepAccountIssue = this.stepAccountIssue(read, institution.id);
    if (stepAccountIssue) return { ok: false, issues: [stepAccountIssue] };
    const withoutTransactions = read.every(({ rows }) => rows.length === 0);
    if (withoutTransactions && !(options.period?.from && options.period.to))
      return { ok: false, issues: [{ field: 'period', message: errorEmptyStatementPeriod }] };
    if (withoutTransactions && options.account_id === undefined)
      return { ok: false, issues: [{ field: 'account_id', message: errorAccountRequired }] };

    const cardsOfInstitution = this.cards.choices().filter((card) => card.institution_id === institution.id);
    const rowAccountCell = (
      row: string[],
      setAt: number,
      cardAt: number,
      numberAt: number,
    ): { cell: string; card?: CardChoice } => {
      const at = (index: number) => (index >= 0 ? (row[index] ?? '').trim() : '');
      const set = at(setAt);
      if (set) return { cell: set };
      const card = at(cardAt);
      if (card) return cardAccountCell(card);
      const number = at(numberAt);
      if (number) return { cell: numberAccountCell(number) };
      if (options.account_id === undefined) return { cell: noAccountCell(errorAccountRequired) };
      return { cell: String(options.account_id), card: fileCard };
    };
    const cardAccountCell = (cell: string): { cell: string; card?: CardChoice } => {
      const digits = cell.replace(/\D/g, '');
      if (digits.length < 4) return { cell: noAccountCell(errorCardNumberDigits) };
      const lastFour = digits.slice(-4);
      const matching = cardsOfInstitution.filter((card) => card.last_four === lastFour);
      const one = onlyOrOnlyActive(matching);
      if (one) return { cell: String(one.account_id), card: one };
      return { cell: noAccountCell(matching.length > 1 ? errorSeveralCards(lastFour) : errorCardNotFound(cell)) };
    };
    const numberAccountCell = (cell: string): string => {
      const matching = accountsByNumber(ofInstitution, cell);
      const one = onlyOrOnlyActive(matching);
      if (one) return String(one.id);
      const digits = numberKey(cell).replace(/\D/g, '');
      if (matching.length > 1) return noAccountCell(errorSeveralAccounts(digits.slice(-4)));
      return noAccountCell(digits.length < 4 ? errorAccountNumberDigits : errorAccountNumberNotFound(cell));
    };
    const today = this.today();
    const dateFormat =
      options.dateFormat ??
      guessDateFormat(
        read.flatMap(({ rows, keys }) =>
          rows.map((row) => (keys.includes('date') ? (row[keys.indexOf('date')] ?? '') : '')),
        ),
        today,
      );
    const rowPositions = this.statementPositions(read, dateFormat, options.row_order ?? 'auto');
    this.importZone = options.time_zone ?? UTC;
    this.syncing = options.fetched === true;
    this.writtenUntilImportEnds = [];
    this.reviewedBy();
    try {
      return inTransaction(this.transact, () => {
        let created: number[] = [];
        const done = this.order.moving((): Result<StatementImportResult> => {
          const results: ImportResult[] = [];
          const fileTables: FileTables = { failed: [], duplicates: [], changed: [] };
          const readRows: TransactionInsert[] = [];
          const written: (StatementWrite & { account_id: number })[] = [];
          try {
            for (const [stepIndex, { step, header, rows, keys, setAt, cardAt, numberAt }] of read.entries()) {
              this.stepPositions = rowPositions[stepIndex];
              const dateAt = keys.indexOf('date');
              const timeFromDate = !keys.includes('time') && dateAt >= 0;
              const currencyAt = keys.indexOf('original_currency');
              const calculatedFields = calculatedFieldKeys.filter((key) => step.calculated?.[key]);
              const calculatedCells = this.calculatedCells(step, options.numberFormat);
              const readCells = (row: string[], index: number) => {
                const cells = header.map((_, i) => row[i] ?? '');
                const time = timeFromDate ? [readTimeAfterDate(row[dateAt] ?? '') ?? ''] : [];
                const account = rowAccountCell(row, setAt, cardAt, numberAt);
                const currency =
                  (currencyAt >= 0 ? (row[currencyAt] ?? '').trim() : '') || account.card?.currency || '';
                const position = options.file_rows ? [String(step.positions?.[index] ?? index + 1)] : [];
                const calculated = calculatedFields.map((key) => calculatedCells.cell(row, key));
                return [...cells, account.cell, currency, ...time, ...calculated, ...position];
              };
              const mapping = Object.fromEntries(
                header.map((h, i) => [
                  h,
                  ROW_ACCOUNT_FIELDS.includes(keys[i]) ||
                  keys[i] === 'original_currency' ||
                  (calculatedFields as string[]).includes(keys[i])
                    ? NOT_READ
                    : keys[i],
                ]),
              );
              const added = [
                ACCOUNT_ID_CELL,
                CURRENCY_CELL,
                ...(timeFromDate ? [TIME_CELL] : []),
                ...calculatedFields.map(addedHeader),
                ...(options.file_rows ? [POSITION_CELL] : []),
              ];
              const addedColumns = {
                [ACCOUNT_ID_CELL]: 'account_id',
                [CURRENCY_CELL]: 'original_currency',
                ...(timeFromDate ? { [TIME_CELL]: 'time' } : {}),
                ...Object.fromEntries(calculatedFields.map((key) => [addedHeader(key), key])),
              };
              this.commissionPayer =
                step.amount_includes_commission === true ? (step.commission_paid_by ?? 'this-account') : null;
              this.readsTrades = keys.includes('bank_quantity') || calculatedFields.includes('bank_quantity');
              this.fileRows = step.positions;
              try {
                const result = this.importRows([[...header, ...added], ...rows.map(readCells)], {
                  ...options,
                  dateFormat,
                  ...(calculatedFields.length > 0 ? { numberFormat: calculatedCells.format } : {}),
                  columns: { ...mapping, ...addedColumns },
                  onDuplicate: 'skip',
                  origin: 'imported',
                });
                if (options.file_rows) addFileRows(fileTables, result, header.length + added.indexOf(POSITION_CELL));
                results.push(withoutAddedColumns(result, header.length, added.length));
              } finally {
                this.stepPositions = [];
                this.commissionPayer = null;
                this.readsTrades = false;
                this.fileRows = undefined;
                pushWithoutSpread(readRows, this.readRows);
                for (const write of this.writtenRows) {
                  written.push(write);
                  this.callWritten.add(write.transaction_id);
                }
                this.readRows = [];
                this.writtenRows = [];
              }
            }
          } finally {
            this.callWritten.clear();
          }
          const fileDates = readRows.map((row) => row.date).sort();
          const anyRowRead = fileDates.length > 0;
          const period = {
            from: options.period?.from || fileDates[0],
            to: options.period?.to || fileDates[fileDates.length - 1],
          };
          if (anyRowRead && (period.from > fileDates[0] || period.to < fileDates[fileDates.length - 1]))
            return { ok: false, issues: [PERIOD_ISSUE] };
          const coveredAccounts =
            withoutTransactions && options.account_id !== undefined
              ? [options.account_id]
              : [...new Set(readRows.map((row) => row.account_id))];
          const statementImportId =
            coveredAccounts.length > 0
              ? this.statements.record({
                  file_name: options.file_name,
                  institution_id: institution.id,
                  fetched: options.fetched,
                  statements: coveredAccounts.map((accountId) => ({
                    account_id: accountId,
                    period,
                    added: withoutTransactions,
                    writes: written
                      .filter((write) => write.account_id === accountId)
                      .map(({ transaction_id, operation, changes, row }) => ({
                        transaction_id,
                        operation,
                        changes,
                        row,
                      })),
                  })),
                })
              : null;
          if (options.format_id !== undefined) this.markFormatUsed(options.format_id);
          const writtenIds = [...new Set(this.writtenUntilImportEnds ?? [])];
          this.writtenUntilImportEnds = null;
          if (writtenIds.length > 0) this.tellWritten(writtenIds);
          created = written.filter((write) => write.operation === 'created').map((write) => write.transaction_id);
          const sum = (key: 'imported' | 'updated' | 'duplicates' | 'failed' | 'changed') =>
            results.reduce((total, result) => total + (result[key] ?? 0), 0);
          return {
            ok: true,
            data: {
              imported: sum('imported'),
              updated: sum('updated'),
              duplicates: sum('duplicates'),
              failed: sum('failed'),
              ...(options.file_rows
                ? fileTablesOf(options.file_rows, fileTables)
                : {
                    duplicateRows: mergeTables(results.map((result) => result.duplicateRows)),
                    failedRows: mergeTables(
                      results.map((result) => result.failedRows),
                      1,
                    ),
                    changedRows: mergeTables(results.map((result) => result.changedRows ?? [])),
                  }),
              dateFormat,
              numberFormat: results[0]?.numberFormat ?? options.numberFormat ?? DEFAULT_NUMBER_FORMAT,
              created: {},
              changed: sum('changed'),
              statement_import_id: statementImportId,
              steps: results.map((result, index) => ({
                name: steps[index].name,
                imported: result.imported,
                updated: result.updated,
                changed: result.changed ?? 0,
                duplicates: result.duplicates,
                failed: result.failed,
              })),
              auto_approved: null,
              reviewed: this.reviewedBy(),
            },
          };
        });
        if (!done.ok || created.length === 0) return done;
        return { ok: true, data: { ...done.data, auto_approved: this.approveImported(created) } };
      });
    } finally {
      this.importZone = null;
      this.syncing = false;
      this.writtenUntilImportEnds = null;
    }
  }

  private stepAccountIssue(
    read: { step: StatementStep; rows: string[][]; setAt: number }[],
    institutionId: number,
  ): Issue | undefined {
    for (const { step, rows, setAt } of read) {
      if (setAt < 0) continue;
      for (const id of new Set(rows.map((row) => (row[setAt] ?? '').trim()).filter(Boolean))) {
        const account = this.accounts.get(Number(id));
        if (!account) return { field: 'account_id', message: errorStepAccountGone(step.name) };
        const ofInstitution = account.institution_id === institutionId;
        if (!ofInstitution && !takesOtherSide(this.institutions.get(account.institution_id)?.kind))
          return { field: 'account_id', message: errorStepAccount };
      }
    }
    return undefined;
  }

  private writtenUntilImportEnds: number[] | null = null;

  private stepPositions: number[] = [];

  private statementPositions(
    read: { step: StatementStep; rows: string[][]; keys: string[] }[],
    dateFormat: string,
    order: RowOrder,
  ): number[][] {
    const numbered = read.map(({ step, rows }) => rows.map((_, i) => step.positions?.[i] ?? i + 1));
    let last = 0;
    for (const numbers of numbered) for (const number of numbers) if (number > last) last = number;
    const newestFirst =
      order === 'newest-first' || (order === 'auto' && this.endsNewestFirst(read, numbered, dateFormat));
    return numbered.map((numbers) => numbers.map((number) => (newestFirst ? last + 1 - number : number)));
  }

  private endsNewestFirst(read: { rows: string[][]; keys: string[] }[], numbered: number[][], dateFormat: string) {
    let first: { number: number; date: string } | undefined;
    let last: { number: number; date: string } | undefined;
    read.forEach(({ rows, keys }, step) => {
      const dateAt = keys.indexOf('date');
      if (dateAt < 0) return;
      const dated = (i: number) => {
        const date = readDate((rows[i][dateAt] ?? '').trim(), dateFormat);
        return date === undefined ? undefined : { number: numbered[step][i], date };
      };
      for (let i = 0; i < rows.length; i++) {
        const row = dated(i);
        if (!row) continue;
        if (!first || row.number < first.number) first = row;
        break;
      }
      for (let i = rows.length - 1; i >= 0; i--) {
        const row = dated(i);
        if (!row) continue;
        if (!last || row.number > last.number) last = row;
        break;
      }
    });
    return first !== undefined && last !== undefined && !(first.date < last.date);
  }

  private importZone: string | null = null;

  private syncing = false;

  private commissionPayer: CommissionPayer | null = null;

  private readsTrades = false;

  private periodIssue(period: StatementImportOptions['period']): Issue | undefined {
    const sides = [period?.from, period?.to].filter((side): side is string => Boolean(side));
    if (sides.some((side) => readDate(side, DEFAULT_DATE_FORMAT) !== side))
      return { field: 'period', message: errorPeriodDate };
    if (period?.from && period.to && period.from > period.to) return { field: 'period', message: errorPeriodOrder };
    return undefined;
  }

  statementDates(steps: StatementStep[], options: { dateFormat?: string } = {}): StatementDates | null {
    const cells = steps.flatMap((step) => {
      const [header = [], ...rows] = step.rows;
      const at = header.findIndex((h) => step.columns[h] === 'date');
      return at < 0 ? [] : rows.map((row) => (row[at] ?? '').trim());
    });
    if (cells.length === 0) return null;
    const dateFormat = options.dateFormat ?? guessDateFormat(cells, this.today());
    const dates = cells
      .map((cell) => (cell ? readDate(cell, dateFormat) : undefined))
      .filter((date): date is string => date !== undefined)
      .sort();
    return dates.length === 0 ? null : { dateFormat, from: dates[0], to: dates[dates.length - 1] };
  }

  statementAmounts(
    step: StatementStep,
    { field = 'original_amount' }: { field?: CalculatedField } = {},
  ): (number | null)[] {
    const [header = [], ...rows] = step.rows;
    const columnOf = (key: string) => header.findIndex((h) => step.columns[h] === key);
    const { value, format } = this.calculatedCells(step);
    const amountOf = (row: string[], key: CalculatedField): number | null | undefined => {
      if (step.calculated?.[key]) {
        const calculated = value(row, key);
        return calculated === null ? undefined : 'amount' in calculated ? calculated.amount : null;
      }
      const cell = importCell(row[columnOf(key)]);
      if (key === 'original_amount') return readNumber(cell, format) ?? null;
      return cell === '' ? undefined : (readAmountCell(cell, format)?.amount ?? null);
    };
    return rows.map((row) => {
      const asked = amountOf(row, field) ?? null;
      if (field !== 'original_amount' || asked === null || step.amount_includes_commission !== true) return asked;
      const commission = amountOf(row, 'bank_commission_amount');
      if (commission === undefined) return asked;
      if (commission === null) return null;
      return withoutCommission(asked, commission, step.commission_paid_by ?? 'this-account') ?? null;
    });
  }

  private calculatedCells(step: StatementStep, numberFormat?: Formats['numberFormat']) {
    const [header = [], ...rows] = step.rows;
    const at = new Map(header.map((name, index) => [name, index]));
    const cellOf = (row: string[], column: string) => importCell(row[at.get(column) ?? -1]);
    const calculation = step.calculated?.original_amount;
    const amountColumns = calculation
      ? [...calculation.multiply, ...(calculation.divide ?? [])]
      : header.filter((name) => step.columns[name] === 'original_amount').slice(0, 1);
    const format =
      numberFormat ?? guessNumberFormat(rows.flatMap((row) => amountColumns.map((column) => cellOf(row, column))));
    const value = (row: string[], field: CalculatedField) =>
      calculate(step.calculated?.[field] as StepCalculation, field, (column) => cellOf(row, column), format);
    const cell = (row: string[], field: CalculatedField): string => {
      const calculated = value(row, field);
      if (calculated === null) return '';
      if ('reason' in calculated) return NOT_CALCULATED_PREFIX + errorNotCalculated(field, calculated.reason);
      return String(calculated.amount).replace(DEFAULT_NUMBER_FORMAT.decimal, format.decimal);
    };
    return { format, value, cell };
  }

  override import(data: string[][], options: ImportOptions = {}): ImportResult {
    return this.order.moving(() => super.import(data, options));
  }

  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = []] = data;
    this.importLookups = this.freshLookups();
    try {
      if (header.includes(ACCOUNT_ID_CELL)) return super.importRows(data, opts);
      return this.importOwnRows(data, opts);
    } finally {
      this.importLookups = null;
    }
  }

  private importOwnRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = []] = data;
    const file = withAccountIdCells(data, opts.columns, this.accounts);
    try {
      return withoutAddedColumns(super.importRows(file.data, { ...opts, columns: file.columns }), header.length, 1);
    } finally {
      this.readRows = [];
      this.writtenRows = [];
    }
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = [...super.rowIssues(row), ...this.futureIssues(row)];
    const { accounts } = this.lookups();
    const account = accountOfCell(row.account_id, (id) => accounts.get(id) ?? null);
    if (!account.ok) return [...issues, ...account.issues];
    return [
      ...issues,
      ...this.currencyIssues(account.data, row.original_currency as string | undefined),
      ...this.tradeIssues(row),
      ...this.includedCommissionIssues(row, account.data),
      ...this.amountCellCurrencyIssues(row),
      ...amountCurrencyPairIssues(row),
      ...commissionCurrencyWithoutAmountIssues(row),
    ];
  }

  private tradeIssues(row: Record<string, unknown>): Issue[] {
    if (!this.readsTrades) return [];
    if (row.bank_quantity == null) return [{ field: 'bank_quantity', message: errorQuantityRequired }];
    if (row.bank_quantity === 0) return [{ field: 'bank_quantity', message: errorQuantityZero }];
    if (!row.bank_asset) return [{ field: 'bank_asset', message: errorAssetRequired }];
    return [];
  }

  private includedCommissionIssues(row: Record<string, unknown>, account: AccountDto): Issue[] {
    if (!this.commissionPayer) return [];
    const commission = row.bank_commission_amount as AmountCell | null | undefined;
    const theirs = commission?.currency ?? (row.bank_commission_currency as string | null | undefined);
    const ours = (row.original_currency as string | undefined) || account.currency;
    const takesSomethingOut = commission !== null && commission !== undefined && commission.amount !== 0;
    if (takesSomethingOut && theirs && ours && theirs !== ours)
      return [{ field: 'bank_commission_amount', message: errorCommissionCurrency(theirs, ours) }];
    if (commission && typeof row.original_amount === 'number') {
      const { original_amount: amount } = row;
      if (withoutCommission(amount, commission.amount, this.commissionPayer) === undefined)
        return [
          { field: 'bank_commission_amount', message: errorCommissionLarger(Math.abs(commission.amount), amount) },
        ];
    }
    return [];
  }

  private amountCellCurrencyIssues(row: Record<string, unknown>): Issue[] {
    const { catalog } = this.lookups();
    const issues: Issue[] = [];
    for (const key of ['bank_counterparty_amount', 'bank_commission_amount'] as const) {
      const cell = row[key] as AmountCell | null | undefined;
      if (cell && typeof cell === 'object' && cell.currency && !catalog.has(cell.currency))
        issues.push({ field: key, message: errorUnsupportedCurrency(cell.currency) });
    }
    return issues;
  }

  private futureIssues(row: Record<string, unknown>): Issue[] {
    const { date, time } = row;
    if (typeof date !== 'string') return [];
    const { now, tomorrow } = this.importLookups?.clock ?? this.clock();
    if (typeof time === 'string' && time) {
      return this.momentOf(date, time, this.importZone ?? UTC) > now
        ? [{ field: 'time', message: errorFutureTime(date, time) }]
        : [];
    }
    return date > tomorrow ? [{ field: 'date', message: errorFutureDate(date) }] : [];
  }

  private currencyIssues(account: AccountDto, currency: string | undefined): Issue[] {
    const field = 'original_currency';
    if (!currency) return account.currency ? [] : [{ field, message: errorCurrencyRequired }];
    const { catalog } = this.lookups();
    if (!catalog.has(currency)) return [{ field, message: errorUnsupportedCurrency(currency) }];
    const issue = accountCurrencyIssue(account.currency, currency);
    return issue ? [issue] : [];
  }

  protected override completeRows(rows: Record<string, unknown>[], indexes: number[] = []): Record<string, unknown>[] {
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const now = Math.floor(this.now().getTime() / 1000);
    return rows.map(({ ignored, ...row }, at) => {
      const out: Record<string, unknown> = { ...row, account_id: Number(row.account_id) };
      const position = this.stepPositions[indexes[at]];
      if (position !== undefined) out.statement_position = position;
      if (ignored === true) out.ignored_at = now;
      if (this.importZone !== null && out.time)
        out.utc_datetime = this.momentOf(out.date as string, out.time as string, this.importZone);
      out.original_currency ??= byId.get(out.account_id as number)?.currency;
      for (const [amount, currency] of [
        ['bank_counterparty_amount', 'bank_counterparty_currency'],
        ['bank_commission_amount', 'bank_commission_currency'],
      ]) {
        const value = row[amount] as AmountCell | undefined;
        if (!value || typeof value !== 'object') continue;
        out[amount] = value.amount;
        if (value.currency && !out[currency]) out[currency] = value.currency;
      }
      if (this.commissionPayer && typeof out.bank_commission_amount === 'number')
        out.original_amount = withoutCommission(
          out.original_amount as number,
          out.bank_commission_amount,
          this.commissionPayer,
        );
      if (this.commissionPayer === 'other-side') for (const key of COMMISSION_FIELDS) delete out[key];
      return out;
    });
  }

  protected override write(
    rows: TransactionInsert[],
    onDuplicate: DuplicatePolicy,
    indexes?: Map<unknown, number>,
  ): WriteCounts<TransactionDto, TransactionInsert> {
    this.readRows = rows;
    const keyOf = (row: { account_id: number; bank_transaction_id?: string | null; original_currency: string }) =>
      JSON.stringify([row.account_id, row.bank_transaction_id, row.original_currency]);
    const inFile = new Map<string, number>();
    for (const row of rows) if (row.bank_transaction_id) inFile.set(keyOf(row), (inFile.get(keyOf(row)) ?? 0) + 1);
    const candidates = rows.filter((row) => row.bank_transaction_id && inFile.get(keyOf(row)) === 1);
    const storedByKey = new Map<string, TransactionDto>();
    const storedCount = new Map<string, number>();
    if (candidates.length > 0) {
      const accountIds = [...new Set(candidates.map((row) => row.account_id))];
      const stored = this.repository.export({
        selection: {
          oneOf: [{ column: 'account_id', values: accountIds }],
          notNull: ['bank_transaction_id'],
        },
        sort: [],
      });
      for (const transaction of stored) {
        if (this.callWritten.has(transaction.id)) continue;
        storedByKey.set(keyOf(transaction), transaction);
        storedCount.set(keyOf(transaction), (storedCount.get(keyOf(transaction)) ?? 0) + 1);
      }
    }
    const sharedByStored = (row: TransactionInsert) => (storedCount.get(keyOf(row)) ?? 0) > 1;
    const withId = candidates.filter((row) => !sharedByStored(row));
    const byId = new Set(withId);
    const plain = rows.filter((row) => !byId.has(row));
    const fresh: TransactionInsert[] = [];
    const duplicates: TransactionInsert[] = [];
    const changed: TransactionInsert[] = [];
    const writtenAs = new Map<TransactionInsert, TransactionDto>();
    const operations = new Map<TransactionInsert, StatementWrite>();
    let updated = 0;
    const changes: TransactionChange[] = [];
    const leaveFile = this.syncing
      ? this.statements.writtenByFiles([...storedByKey.values()].map((transaction) => transaction.id))
      : new Set<number>();
    for (const row of withId) {
      const stored = storedByKey.get(keyOf(row));
      if (!stored) {
        fresh.push(row);
        continue;
      }
      const differs = this.differing(row, stored).filter(
        (key) => (key !== 'time' || !sameSecond(row, stored)) && (!leaveFile.has(stored.id) || key === 'bank_status'),
      );
      if (differs.length === 0) {
        duplicates.push(row);
        continue;
      }
      const values = Object.fromEntries(
        differs.map((key) => [key, (row as Record<string, unknown>)[key]]),
      ) as Partial<TransactionInsert>;
      writtenAs.set(row, this.repository.update([stored.id], values).updated[0]);
      const kept = stored as Record<string, unknown>;
      const onlyFills = differs.every((key) => key === 'bank_status' || kept[key] === null || kept[key] === undefined);
      if (onlyFills) updated += 1;
      else {
        changed.push(row);
        changes.push({ before: stored, after: writtenAs.get(row) as TransactionDto });
      }
      operations.set(row, {
        transaction_id: stored.id,
        operation: onlyFills ? 'updated' : 'changed',
        changes: changesOf(differs, stored, values),
      });
    }
    const inserted = fresh.length > 0 ? this.repository.insertNew(fresh) : [];
    fresh.forEach((row, index) => writtenAs.set(row, inserted[index]));
    void onDuplicate;
    const writtenByFile = new Set([...writtenAs.values()].map((dto) => dto.id).concat([...this.callWritten]));
    const { fresh: plainFresh, stored: copies } =
      plain.length > 0 ? this.pairWithStored(plain, writtenByFile) : { fresh: [], stored: [] };
    const plainDuplicates: TransactionInsert[] = [];
    for (const [row, stored] of copies) {
      const differs = this.differing(row, stored);
      const kept = stored as Record<string, unknown>;
      const changesStoredValue = differs.some((key) => kept[key] !== null && kept[key] !== undefined);
      if (differs.length === 0 || changesStoredValue) {
        plainDuplicates.push(row);
        continue;
      }
      const values = Object.fromEntries(
        differs.map((key) => [key, (row as Record<string, unknown>)[key]]),
      ) as Partial<TransactionInsert>;
      writtenAs.set(row, this.repository.update([stored.id], values).updated[0]);
      operations.set(row, {
        transaction_id: stored.id,
        operation: 'updated',
        changes: changesOf(differs, stored, values),
      });
      updated += 1;
    }
    const plainInserted = plainFresh.length > 0 ? this.repository.insertNew(plainFresh) : [];
    plainFresh.forEach((row, index) => writtenAs.set(row, plainInserted[index]));
    if (changes.length > 0) this.tellChanged(changes);
    this.writtenRows = rows.flatMap((row) => {
      const dto = writtenAs.get(row);
      if (!dto) return [];
      const write = operations.get(row) ?? { transaction_id: dto.id, operation: 'created' as const, changes: null };
      const index = indexes?.get(row);
      const fileRow = index === undefined ? null : (this.fileRows?.[index] ?? index + 1);
      return [{ ...write, row: fileRow, account_id: dto.account_id }];
    });
    return {
      imported: inserted.length + plainInserted.length,
      updated,
      duplicates: [...duplicates, ...plainDuplicates],
      rows: rows.flatMap((row) => {
        const dto = writtenAs.get(row);
        return dto ? [dto] : [];
      }),
      changed,
    };
  }

  private differing(row: TransactionInsert, stored: TransactionDto): string[] {
    const given = row as Record<string, unknown>;
    const kept = stored as Record<string, unknown>;
    return Object.keys(this.fields).filter((key) => {
      const a = given[key];
      const b = kept[key] ?? null;
      if (a === null || a === undefined) return false;
      return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) > SAME_NUMBER_TOLERANCE : a !== b;
    });
  }

  protected override sameRecord(imported: TransactionInsert, stored: TransactionDto): boolean {
    return imported.time == null || stored.time == null || imported.time === stored.time;
  }

  statusOf(id: number): (TransactionDto & TransactionStatusColumns) | null {
    return this.statusRows([id])[0] ?? null;
  }

  statusesOf(ids: number[]): (TransactionDto & TransactionStatusColumns)[] {
    return this.statusRows(ids);
  }

  shownStatuses(ids: number[]): Map<number, TransactionStatusColumns & TransactionReviewColumn> {
    if (ids.length === 0) return new Map();
    const [currency] = this.currencies.defaultCodes();
    const rows = this.statusView().export({
      selection: { filter: { currency }, oneOf: [{ column: 'id', values: ids }] },
      sort: [],
    });
    return new Map(
      rows.map(({ id, records, linked_amount, status, review, status_at }) => [
        id,
        { records, linked_amount, status, review, status_at },
      ]),
    );
  }

  descriptions(ids: number[]): Map<number, string | null> {
    const rows = this.repository.sum({
      oneOf: [{ column: 'id', values: ids }],
      column: 'id',
      groupBy: ['id', 'bank_description'],
    });
    return new Map(rows.map((row) => [row.id, row.bank_description]));
  }

  ignore(
    selection: TableSelection<TransactionSelectionFilter, TransactionDto>,
  ): Result<{ ignored: number; skipped: number }> {
    const rows = this.statusRows(this.selectedIds(selection));
    const skipped = rows.filter((row) => row.records > 0).length;
    const ids = rows.filter((row) => row.records === 0 && row.status !== 'ignored').map((row) => row.id);
    const at = Math.floor(this.now().getTime() / 1000);
    const ignored = ids.length > 0 ? this.repository.update(ids, { ignored_at: at }).updated.length : 0;
    return { ok: true, data: { ignored, skipped } };
  }

  restore(selection: TableSelection<TransactionSelectionFilter, TransactionDto>): { restored: number } {
    const ids = this.statusRows(this.selectedIds(selection))
      .filter((row) => row.status === 'ignored')
      .map((row) => row.id);
    if (ids.length === 0) return { restored: 0 };
    return { restored: this.repository.update(ids, { ignored_at: null }).updated.length };
  }

  statusCounts(filter: TransactionListOptions = {}): Record<TransactionStatus, number> {
    const { status, ...rest } = filter;
    void status;
    const [currency] = this.currencies.defaultCodes();
    const repo = this.toViewFilter(rest) as FilterOptions<TransactionListRow>;
    const counts: Record<TransactionStatus, number> = { pending: 0, approved: 0, ignored: 0 };
    const groups = this.statusView().sum({
      ...repo,
      filter: { ...repo.filter, currency },
      column: 'amount',
      groupBy: ['status'],
    });
    for (const group of groups) counts[group.status] = group.count;
    return counts;
  }

  private statusView(): ReadRepository<TransactionListRow> {
    return this.readRepository as unknown as ReadRepository<TransactionListRow>;
  }

  private statusRows(ids: number[]): (TransactionDto & TransactionStatusColumns)[] {
    if (ids.length === 0) return [];
    const rows = this.repository.export({ selection: ids, sort: [] });
    const sums = new Map<number, { records: number; adds: number; at: number }>();
    for (const record of this.records.added(rows.map((row) => row.id))) {
      const sum = sums.get(record.transaction_id) ?? { records: 0, adds: 0, at: record.created_at };
      sums.set(record.transaction_id, {
        records: sum.records + 1,
        adds: sum.adds + record.adds,
        at: Math.max(sum.at, record.created_at),
      });
    }
    return rows.map((row) => {
      const sum = sums.get(row.id);
      const approved =
        sum !== undefined &&
        roundHalfAwayFromZeroAsSqlite(sum.adds) === roundHalfAwayFromZeroAsSqlite(row.original_amount);
      const status: TransactionStatus = row.ignored_at != null ? 'ignored' : approved ? 'approved' : 'pending';
      return {
        ...row,
        records: sum?.records ?? 0,
        linked_amount: sum?.adds ?? 0,
        status,
        status_at: row.ignored_at ?? sum?.at ?? null,
      };
    });
  }

  history(id: number): ImportHistoryEntry[] {
    return this.statements.historyOf(id) as ImportHistoryEntry[];
  }

  revert(values: Map<number, Partial<TransactionInsert>>): void {
    this.order.moving(() => {
      const written: TransactionDto[] = [];
      const changes: TransactionChange[] = [];
      for (const [id, patch] of values) {
        const before = this.get(id);
        const after = this.repository.update([id], patch).updated;
        written.push(...after);
        if (before && after.length > 0) changes.push({ before, after: after[0] });
      }
      if (written.length > 0) this.afterWrite(written);
      if (changes.length > 0) this.tellChanged(changes);
    });
  }

  private readonly deletingListeners: ((ids: number[]) => void)[] = [];
  private readonly writtenListeners: ((ids: number[]) => void)[] = [];
  private readonly changedListeners: ((changes: TransactionChange[]) => void)[] = [];
  private records: TransactionRecordsSource = { counts: () => [], added: () => [] };

  onDeleting(listener: (ids: number[]) => void): void {
    this.deletingListeners.push(listener);
  }

  onWritten(listener: (ids: number[]) => void): void {
    this.writtenListeners.push(listener);
  }

  private proposalKinds: (kinds: string[]) => number[] = () => [];

  setProposalKinds(source: (kinds: string[]) => number[]): void {
    this.proposalKinds = source;
  }

  private approveImported: (created: number[]) => AutoApproval | null = () => null;

  setImportApprover(source: (created: number[]) => AutoApproval | null): void {
    this.approveImported = source;
  }

  private reviewedBy: () => number = () => 0;

  setReviewCounter(source: () => number): void {
    this.reviewedBy = source;
  }

  private approved: ApprovedSource = () => [];

  private approvalMarks: (ids: number[]) => Map<number, ApprovalMark> = () => new Map();

  setApprovedSource(source: ApprovedSource, marks: (ids: number[]) => Map<number, ApprovalMark>): void {
    this.approved = source;
    this.approvalMarks = marks;
  }

  protected override afterWrite(rows: TransactionDto[]): void {
    super.afterWrite(rows);
    const ids = rows.map((row) => row.id);
    if (this.writtenUntilImportEnds) pushWithoutSpread(this.writtenUntilImportEnds, ids);
    else this.tellWritten(ids);
  }

  private tellWritten(ids: number[]): void {
    for (const listener of this.writtenListeners) listener(ids);
  }

  onChanged(listener: (changes: TransactionChange[]) => void): void {
    this.changedListeners.push(listener);
  }

  setRecordsSource(source: TransactionRecordsSource): void {
    this.records = source;
  }

  private tellChanged(changes: TransactionChange[]): void {
    for (const listener of this.changedListeners) listener(changes);
  }

  override delete(id: number): Result<DeleteResult> {
    return inTransaction(this.transact, () =>
      this.order.moving(() => {
        for (const listener of this.deletingListeners) listener([id]);
        return super.delete(id);
      }),
    );
  }

  override batchDelete(
    selection: TableSelection<TransactionSelectionFilter, TransactionDto>,
  ): Result<BatchDeleteResult<TransactionDto>> {
    const ids = this.selectedIds(selection);
    return inTransaction(this.transact, () =>
      this.order.moving(() => {
        if (ids.length > 0) for (const listener of this.deletingListeners) listener(ids);
        return super.batchDelete(ids);
      }),
    );
  }

  override relations(selection: number | TableSelection<TransactionSelectionFilter, TransactionDto>): Relation[] {
    const ids = typeof selection === 'number' ? [selection] : this.selectedIds(selection);
    const count = ids.length > 0 ? this.statements.importIdsOf({ transactionIds: ids }).length : 0;
    return [...this.recordCounts(ids), ...(count > 0 ? [{ table: 'statement_imports', count, currencies: [] }] : [])];
  }

  recordCounts(ids: number[]): Relation[] {
    return this.records.counts(ids);
  }

  override list(options: TransactionListOptions = {}): TransactionListResult {
    const { withProposals = true, ...rest } = options;
    const result = super.list(
      rest as Parameters<ConvertedService<TransactionDto, TransactionInsert, Fields>['list']>[0],
    );
    const items = withAccountColumns(this.withStatus(result.items), this.accounts);
    const proposed = withProposals ? this.withProposal(items) : items.map((item) => ({ ...item, proposal: null }));
    return { ...result, items: this.withApproval(proposed) as TransactionListResult['items'] };
  }

  private withApproval<R extends { id: number } & TransactionStatusColumns>(rows: R[]): (R & ApprovalColumns)[] {
    const marks = this.approvalMarks(rows.filter((row) => row.status !== 'pending').map((row) => row.id));
    return rows.map((row) => ({
      ...row,
      approval_source: row.status === 'pending' ? null : (marks.get(row.id)?.source ?? 'manual'),
      approval_edited: marks.get(row.id)?.edited ?? false,
    }));
  }

  private withProposal<R extends { id: number }>(rows: R[]): (R & { proposal: TransactionProposal | null })[] {
    if (rows.length === 0) return [];
    const fromView = rows.every((row) => 'proposal_level' in row);
    const open = fromView
      ? []
      : (rows as (R & Partial<TransactionStatusColumns & TransactionReviewColumn>)[])
          .filter((row) => row.review || ((row.status ?? 'pending') === 'pending' && (row.records ?? 0) === 0))
          .map((row) => row.id);
    const options = new Map<number, ProposalOption[]>();
    for (const option of this.proposalOptions.of(open)) {
      const own = options.get(option.transaction_id);
      if (own) own.push(option);
      else options.set(option.transaction_id, [option]);
    }
    const worked = new Map(
      open.map((id): [number, Partial<TransactionViewRow>] => {
        const own = options.get(id);
        if (!own) return [id, { proposal_level: 'unmatched' }];
        const { action, table, label, level } = proposalOf(own);
        return [id, { proposal_action: action, proposal_table: table, proposal_label: label, proposal_level: level }];
      }),
    );
    return rows.map((row) => {
      const view: Partial<TransactionViewRow> | undefined = fromView ? row : worked.get(row.id);
      const own = Object.fromEntries(
        Object.entries(row).filter(([key]) => !(PROPOSAL_COLUMNS as readonly string[]).includes(key)),
      ) as R;
      const level = view?.proposal_level ?? null;
      const proposal =
        level === null
          ? null
          : {
              action: view?.proposal_action ?? null,
              table: view?.proposal_table ?? null,
              label: view?.proposal_label ?? null,
              level,
            };
      return { ...own, proposal };
    });
  }

  private withStatus<R extends { id: number }>(rows: R[]): (R & TransactionStatusColumns & TransactionReviewColumn)[] {
    if (rows.every((row) => 'status' in row)) return rows as (R & TransactionStatusColumns & TransactionReviewColumn)[];
    const byId = this.shownStatuses(rows.map((row) => row.id));
    return rows.map((row) => {
      const listed = byId.get(row.id);
      return {
        ...row,
        records: listed?.records ?? 0,
        linked_amount: listed?.linked_amount ?? 0,
        status: listed?.status ?? 'pending',
        review: listed?.review ?? null,
        status_at: listed?.status_at ?? null,
      };
    });
  }

  override filledColumns(options: TransactionListOptions = {}): string[] {
    return super.filledColumns(
      options as Parameters<ConvertedService<TransactionDto, TransactionInsert, Fields>['filledColumns']>[0],
    );
  }

  override options(column: string): string[] {
    if (column !== 'account_id') return super.options(column);
    return this.repository.distinct(['account_id']).map((row) => String(row.account_id));
  }

  protected override toRepoFilter(filter: FilterDtoOf<Fields> & TransactionFilters): FilterOptions<TransactionDto> {
    return this.transactionFilter(filter, { readsListView: false });
  }

  protected override toViewFilter(filter: object): FilterOptions<TransactionDto & ConvertedColumns> {
    return this.transactionFilter(filter, { readsListView: true });
  }

  private transactionFilter(
    filter: FilterDtoOf<Fields> & TransactionFilters,
    { readsListView }: { readsListView: boolean },
  ): FilterOptions<TransactionDto> {
    const {
      flow,
      institution_id: institutionIds,
      statement_import_id: importIds,
      operation: operations,
      status: statuses,
      id: ids,
      proposal: proposals,
      level: levels,
      approval_id: approvalIds,
      approval_rule_id: approvalRuleIds,
      approval_source: sources,
      approval_date: days,
      ...own
    } = filter ?? {};
    const options = accountInstitution(super.toRepoFilter(own as FilterDtoOf<Fields>), this.accounts, institutionIds);
    if (importIds?.length) {
      const ids = this.statements.transactionIdsOf(importIds, operations);
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    if (ids?.length) options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids }];
    if (statuses?.length && readsListView) {
      const byStatus = { column: 'status', values: statuses } as unknown as OneOfSpec<TransactionDto>;
      options.oneOf = [...(options.oneOf ?? []), byStatus];
    } else if (statuses?.length) {
      const [currency] = this.currencies.defaultCodes();
      const ids = this.statusView()
        .sum({ filter: { currency }, oneOf: [{ column: 'status', values: statuses }], column: 'id', groupBy: ['id'] })
        .map((row) => row.id);
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    if (proposals?.length) {
      const ids = this.proposalKinds(proposals);
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    if (approvalIds?.length || approvalRuleIds?.length) {
      const ids = this.approved({ approvalIds, ruleIds: approvalRuleIds });
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    const [source] = new Set(sources).size === 1 ? (sources ?? []) : [];
    if (source) {
      const autoApproved = new Set(this.approved({ source: 'auto' }));
      const ids = this.settledIds({}).filter((id) => autoApproved.has(id) === (source === 'auto'));
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    if (days?.from || days?.to) {
      const ids = this.settledIds(days);
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    const byProposal = [
      ...(levels?.length ? [{ column: 'proposal_level', values: levels }] : []),
    ] as unknown as OneOfSpec<TransactionDto>[];
    if (byProposal.length > 0 && readsListView) options.oneOf = [...(options.oneOf ?? []), ...byProposal];
    else if (byProposal.length > 0) {
      const [currency] = this.currencies.defaultCodes();
      const ids = this.statusView()
        .sum({ filter: { currency }, oneOf: byProposal, column: 'id', groupBy: ['id'] })
        .map((row) => row.id);
      options.oneOf = [...(options.oneOf ?? []), idFilter(ids)];
    }
    const directions = new Set(flow ?? []);
    const ranges = [...(options.ranges ?? [])];
    if (directions.size === 1)
      ranges.push({ column: 'original_amount', ...(directions.has('in') ? { gte: 0 } : { lt: 0 }) });
    return accountSearch({ ...options, ranges: ranges.length > 0 ? ranges : undefined }, this.accounts);
  }

  private settledIds({ from, to }: { from?: string; to?: string }): number[] {
    const [currency] = this.currencies.defaultCodes();
    const secondsOf = (day: string, add: number) => {
      const [year, month, date] = day.split('-').map(Number);
      return new Date(year, month - 1, date + add).getTime() / 1000;
    };
    return this.statusView()
      .sum({
        filter: { currency },
        oneOf: [{ column: 'status', values: ['approved', 'ignored'] }],
        ...((from || to) && {
          ranges: [
            {
              column: 'status_at',
              ...(from && { gte: secondsOf(from, 0) }),
              ...(to && { lt: secondsOf(to, 1) }),
            },
          ],
        }),
        column: 'id',
        groupBy: ['id'],
      })
      .map((row) => row.id);
  }

  protected override toRepoSort(sortBy?: keyof TransactionDto, sortOrder?: 'asc' | 'desc'): SortSpec<TransactionDto>[] {
    return sortByAccount(super.toRepoSort(sortBy, sortOrder), this.accounts);
  }

  protected override listTotals(
    filter: FilterOptions<TransactionDto & ConvertedColumns>,
    withSummary: boolean,
  ): { count: number; summary?: TransactionSummary } {
    if (!withSummary) return super.listTotals(filter, false);
    const currency = String(filter.filter?.currency);
    const groups = this.directionView().sum({
      ...(filter as FilterOptions<TransactionViewRow>),
      column: 'amount',
      groupBy: ['direction'],
    });
    const part = (direction: TransactionDirection, sign: number): ListSummary & { count: number } => {
      const group = groups.find((row) => row.direction === direction);
      const count = group?.count ?? 0;
      return {
        totalAmount: withoutNegativeZero(sign * (group?.sum ?? 0)),
        currency,
        unconverted: count - (group?.filled ?? 0),
        count,
      };
    };
    const summary = { in: part('in', 1), out: part('out', -1) };
    return { count: summary.in.count + summary.out.count, summary };
  }

  private directionView(): ReadRepository<TransactionViewRow> {
    return this.readRepository as unknown as ReadRepository<TransactionViewRow>;
  }

  protected override unconvertedSummary(
    filter: FilterDtoOf<Fields>,
    currency: string,
    count: number,
  ): TransactionSummary {
    void filter;
    const none = { totalAmount: 0, currency, unconverted: count };
    return { in: none, out: none };
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'ignored') return (row) => this.fields.ignored.exportFormat(row.ignored_at != null);
    if (!FILE_ACCOUNT_COLUMNS.includes(column as AccountColumn)) return super.formatField(column);
    return accountColumnFormatter(column as AccountColumn, this.accounts);
  }
}

function amountCurrencyPairIssues(row: Record<string, unknown>): Issue[] {
  const issues: Issue[] = [];
  const pairs = [
    ['bank_original_amount', 'bank_original_currency'],
    ['bank_counterparty_amount', 'bank_counterparty_currency'],
  ] as const;
  for (const [amount, currency] of pairs) {
    const cell = row[amount];
    const cellCurrency = (cell as AmountCell | null | undefined)?.currency;
    const value = cell !== null && typeof cell === 'object' ? (cell as AmountCell).amount : cell;
    if (value != null && !row[currency] && !cellCurrency)
      issues.push({ field: currency, message: errorWithCurrency(amount, currency) });
    if (value == null && row[currency]) issues.push({ field: amount, message: errorWithCurrency(currency, amount) });
  }
  return issues;
}

function commissionCurrencyWithoutAmountIssues(row: Record<string, unknown>): Issue[] {
  const commission = row.bank_commission_amount as AmountCell | null | undefined;
  if (commission == null && row.bank_commission_currency)
    return [
      {
        field: 'bank_commission_amount',
        message: errorWithCurrency('bank_commission_currency', 'bank_commission_amount'),
      },
    ];
  return [];
}

function changesOf(keys: string[], stored: TransactionDto, values: Partial<TransactionInsert>): StatementChanges {
  const before = stored as Record<string, unknown>;
  const after = values as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, [before[key] ?? null, after[key]]]));
}

type FileTables = {
  failed: { position: number; error: string }[];
  duplicates: number[];
  changed: number[];
};

function addFileRows(tables: FileTables, result: ImportResult, positionAt: number): void {
  const position = (cells: string[]) => Number(cells[positionAt]);
  for (const cells of result.failedRows.slice(1))
    tables.failed.push({ position: position(cells), error: cells[cells.length - 1] });
  for (const cells of result.duplicateRows.slice(1)) tables.duplicates.push(position(cells));
  for (const cells of (result.changedRows ?? []).slice(1)) tables.changed.push(position(cells));
}

function fileTablesOf(
  fileRows: string[][],
  tables: FileTables,
): Pick<StatementImportResult, 'failedRows' | 'duplicateRows' | 'changedRows'> {
  const [header = []] = fileRows;
  const table = (positions: number[]) => {
    const unique = [...new Set(positions)].sort((a, b) => a - b);
    return unique.length === 0 ? [] : [header, ...unique.map((position) => fileRows[position] ?? [])];
  };
  const errors = new Map<number, string[]>();
  for (const { position, error } of tables.failed) {
    const reasons = errors.get(position) ?? [];
    if (!reasons.includes(error)) reasons.push(error);
    errors.set(position, reasons);
  }
  const failed = [...errors.keys()].sort((a, b) => a - b);
  return {
    failedRows:
      failed.length === 0
        ? []
        : [
            [...header, 'Error'],
            ...failed.map((position) => [
              ...header.map((_, i) => fileRows[position]?.[i] ?? ''),
              (errors.get(position) ?? []).join('; '),
            ]),
          ],
    duplicateRows: table(tables.duplicates),
    changedRows: table(tables.changed),
  };
}

function mergeTables(tables: string[][][], trailingColumns = 0): string[][] {
  const filled = tables.filter((table) => table.length > 1);
  if (filled.length <= 1) return filled[0] ?? [];
  const own = (header: string[]) => header.slice(0, header.length - trailingColumns);
  const header = [...new Set(filled.flatMap(([first]) => own(first)))];
  const tail = filled[0][0].slice(filled[0][0].length - trailingColumns);
  return [
    [...header, ...tail],
    ...filled.flatMap(([first, ...rows]) =>
      rows.map((cells) => [
        ...header.map((name) => {
          const at = own(first).indexOf(name);
          return at < 0 ? '' : (cells[at] ?? '');
        }),
        ...cells.slice(cells.length - trailingColumns),
      ]),
    ),
  ];
}

function roundHalfAwayFromZeroAsSqlite(value: number): number {
  return (Math.sign(value) * Math.round(Math.abs(value) * 100)) / 100;
}
