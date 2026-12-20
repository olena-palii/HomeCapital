import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { proposalOf, rowOrders } from '@db';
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

/**
 * Header of the column a statement import adds for the currency of each row: the cell of the file, else the currency
 * of the card that names the row's account.
 */
const CURRENCY_CELL = '\u0000currency';

/** Header of the column a statement import adds when no column holds the time: the time of the date cell. */
const TIME_CELL = '\u0000time';

/** Header of the column a statement import adds, not read, for the number in the file of each row. */
const POSITION_CELL = '\u0000position';

export const errorCurrencyRequired = 'Currency is required';
export const errorAccountNumberDigits = 'Account number needs four digits';
export const errorAccountRequired = 'Account is required';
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
export const errorWithCurrency = (amount: string, currency: string) =>
  `${readableName(currency)} must be set with ${readableName(amount)}`;

/** `bank_counterparty_currency` as messages name it: `Bank counterparty currency`. */
function readableName(key: string): string {
  const text = key.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** An id no transaction has: a filter that matches nothing. */
const NO_IDS = [0];

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The time of a transaction, `HH:mm:ss`. Import reads a cell that is a time as a whole, as `readTime` does. */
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

/** A sum of amounts rounded to 8 decimal places: without the float error, with every amount a statement writes. */
const withoutFloatError = (sum: number) => Math.round(sum * 1e8) / 1e8;

/**
 * Who paid the commission an amount includes: the account of the row, or the other side of it, such as the bank account
 * of a withdrawal whose row also writes the cash.
 */
export const commissionPayers = ['this-account', 'other-side'] as const;
export type CommissionPayer = (typeof commissionPayers)[number];

/**
 * The amount of the operation of a row whose amount includes its commission, whatever the sign of the commission.
 * @param amount - the amount, after the sign rule of the step.
 * @param commission - the commission, in the currency of the amount.
 * @param payer - who paid the commission.
 * @returns the amount; none when the other side paid a commission larger than the amount.
 */
function withoutCommission(amount: number, commission: number, payer: CommissionPayer): number | undefined {
  if (payer === 'this-account') return withoutFloatError(amount + Math.abs(commission));
  const left = withoutFloatError(amount - Math.abs(commission));
  return amount >= 0 && left < 0 ? undefined : left;
}

/** The values of a commission: not stored on an account that did not pay it. */
const COMMISSION_FIELDS = [
  'bank_commission_amount',
  'bank_commission_currency',
  'bank_commission_type',
  'bank_commission_description',
] as const;

/** An amount with the currency the cell may write after it: `3762,00 USD`. */
type AmountCell = { amount: number; currency?: string };

/** The current moment as `YYYY-MM-DDTHH:mm:ssZ` and tomorrow of the computer as `YYYY-MM-DD`. */
type ImportClock = { now: string; tomorrow: string };

/**
 * An amount a cell may write with its currency (`3762,00 USD`). Import reads `AmountCell`; the service stores the
 * amount and takes the currency.
 */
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
      { error: (i) => errorUnrecognized(this.name, i.input, 'number') },
    );
    return z.preprocess(read, this.isOptional ? schema.optional() : schema);
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

/**
 * Reads an amount and the currency code written before or after it.
 * @param text - trimmed text: `3762,00 USD`, `USD 3762.00`, or a number alone.
 * @param format - number format of the file.
 */
function readAmountCell(text: string, format: Formats['numberFormat']): AmountCell | undefined {
  const match = /^(?:([A-Za-z]{3})\s*)?([^A-Za-z]+?)(?:\s*([A-Za-z]{3}))?$/.exec(text);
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
    original_amount: new SignedNumberField('original_amount'),
    // A row without a currency takes the currency of its account.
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
    bank_original_amount: new SignedNumberField('bank_original_amount').nullable(),
    bank_original_currency: new CurrencyCodeField('bank_original_currency', currencyCodes).nullable(),
    bank_exchange_rate: new SignedNumberField('bank_exchange_rate').nullable(),
    bank_balance_after: new SignedNumberField('bank_balance_after').nullable(),
    bank_category: new StringField('bank_category').nullable(),
    bank_commission_amount: new AmountWithCurrencyField('bank_commission_amount').nullable(),
    bank_commission_currency: new CurrencyCodeField('bank_commission_currency', currencyCodes).nullable(),
    bank_commission_type: new StringField('bank_commission_type').nullable(),
    bank_commission_description: new StringField('bank_commission_description').nullable(),
    bank_counterparty_amount: new AmountWithCurrencyField('bank_counterparty_amount').nullable(),
    bank_counterparty_currency: new CurrencyCodeField('bank_counterparty_currency', currencyCodes).nullable(),
    bank_external_commission: new StringField('bank_external_commission').nullable(),
    bank_asset: new StringField('bank_asset').nullable(),
    bank_quantity: new SignedNumberField('bank_quantity').nullable(),
    bank_price: new SignedNumberField('bank_price').nullable(),
    // Whether the transaction is ignored, as a file has it: an import ignores it at the time of the import.
    ignored: new BooleanField('ignored').optional(),
  }) as const satisfies FieldsOf<
    Omit<TransactionDto, 'ignored_at' | 'utc_datetime' | 'statement_position'> & { ignored: boolean }
  >;

/** The fields and the `amount_range` list filter, which is not a field: it is only typed here, so the filter DTO names it. */
type Fields = ReturnType<typeof fields> & { amount_range: AmountRangeFilter };

/** The columns of a transaction a file holds, besides those of its account. */
const VALUE_COLUMNS = Object.keys(fields(() => new Date(), [])).filter((key) => key !== 'account_id');

/** Columns `export` accepts, in file order: every stored column, the account as Balances writes it. */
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

/** The fields of a statement that name the account of a row: set by hand, by a card, or by a number. */
const ROW_ACCOUNT_FIELDS = ['account_id', 'card_number', 'account_number'];

/** The columns of an export or own import file that name the account. */
const FILE_ACCOUNT_COLUMNS: readonly AccountColumn[] = ['institution', 'account', 'account_number'];

/** Filters of transactions besides those of their fields. */
export type TransactionFilters = {
  institution_id?: number[];
  /** By the sign of the amount: `in` is 0 or more, `out` below 0. */
  flow?: ('in' | 'out')[];
  /** The transactions these statement imports wrote. */
  statement_import_id?: number[];
  /** Read only with `statement_import_id`: only the transactions written that way. */
  operation?: StatementOperation[];
  /** By the status worked out from the records, or ignored. */
  status?: TransactionStatus[];
  /** These transactions: the one a page opens with its details. */
  id?: number[];
  /** By the results of the proposal: a table, or `ignore`, of any of its matches. */
  proposal?: (RuleTable | 'refunds' | 'ignore')[];
  /** By the level of the proposal. */
  level?: ProposalLevel[];
  /** The transactions these approvals approved or ignored, while what they did stands. */
  approval_id?: number[];
  /** The transactions approved or ignored by a proposal of these rules, while that stands. */
  approval_rule_id?: number[];
  /** By who took them out of Pending: a rule with auto approval, or the user, also without an approval. */
  approval_source?: ApprovalSource[];
  /** By the local day they were approved or ignored on, `YYYY-MM-DD`, both counted; an end left out is open. */
  approval_date?: { from?: string; to?: string };
};

/** What an approval says of a transaction: who made it, and whether the user wrote its record after it. */
export type ApprovalMark = { source: ApprovalSource; edited: boolean };

/** What a listed transaction says of its approval; no source while it is pending. */
export type ApprovalColumns = { approval_source: ApprovalSource | null; approval_edited: boolean };

/**
 * The proposal of a pending transaction without records or with an open review, as the view `transactions_list` works
 * it out: the action, the table, and the label of its one match, or `Several matches`, and the level; none for a
 * transaction without a candidate, which is `unmatched`.
 */
export type TransactionProposal = {
  action: RuleAction | null;
  table: RuleTable | null;
  label: string | null;
  level: ProposalLevel;
};

/** The columns of the view that hold the proposal. */
const PROPOSAL_COLUMNS = ['proposal_action', 'proposal_table', 'proposal_label', 'proposal_level'] as const;

/** The transactions that approvals, rules, and a source approved or ignored; what is empty or missing filters nothing. */
export type ApprovedSource = (filter: {
  approvalIds?: number[];
  ruleIds?: number[];
  source?: ApprovalSource;
}) => number[];

/** What a selection of transactions filters by. */
type TransactionSelectionFilter = FilterDtoOf<Fields> & TransactionFilters;

/**
 * What `list` answers as its summary, in the chosen currency: money in, and money out as a positive amount, each
 * counting its own transactions.
 */
export type TransactionSummary = { in: ListSummary; out: ListSummary };

/** Money in, an amount of 0 or more, or money out. */
type TransactionDirection = 'in' | 'out';

/** What a listed transaction says of its records and its status, as the view `transactions_list` works it out. */
export type TransactionStatusColumns = {
  records: number;
  linked_amount: number;
  status: TransactionStatus;
  status_at: number | null;
};

/**
 * Why an approved or ignored transaction is asked about again: Vacations fits it, or an import changed it, `bank` when
 * both; it is then listed as pending, with a proposal. A transaction of several records whose amount an import changed
 * so that they no longer add up is `bank` too, without a proposal. None for any other.
 */
export type TransactionReviewColumn = { review: ReviewReason | null };

/** The place of a transaction among all transactions, oldest first, as the table `transaction_order` keeps it. */
export type TransactionOrderColumns = { sequence: number };

/** What `TransactionService` reads of the records made of transactions, from the links service. */
export type TransactionRecordsSource = {
  /** The records of the transactions, per table. */
  counts: (ids: number[]) => Relation[];
  /** Every record of the transactions: what it adds, signed, and when it was made. */
  added: (ids: number[]) => { transaction_id: number; adds: number; created_at: number }[];
};

/** A listed transaction in a chosen currency: one that is not converted has no rate. */
export type TransactionListRow = TransactionDto &
  Omit<ConvertedColumns, 'rate_match' | 'transaction_sequence'> & {
    rate_match: RateMatch | null;
  } & RecordAccountColumns &
  TransactionStatusColumns &
  TransactionReviewColumn &
  TransactionOrderColumns;

/** A row of the view `transactions_list` with the columns of the proposal, and the direction the summary reads. */
export type TransactionViewRow = TransactionListRow & {
  direction: TransactionDirection;
  proposal_action: RuleAction | null;
  proposal_table: RuleTable | null;
  proposal_label: string | null;
  proposal_level: ProposalLevel | null;
};

type TransactionList = ConvertedService<TransactionDto, TransactionInsert, Fields, never, TransactionSummary>['list'];
/** What `TransactionService.list` takes: filters, sort, pagination, and the currency to convert into. */
export type TransactionListOptions = Omit<NonNullable<Parameters<TransactionList>[0]>, 'sortBy'> &
  TransactionFilters & {
    sortBy?: keyof (TransactionDto & ConvertedColumns & TransactionStatusColumns & TransactionOrderColumns);
    /** False leaves the proposal of every row out, for a list that does not show it; the rows then have none. */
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

/** A row of the view `transactions_plain`: one of `transactions_list` without the proposal. */
export type TransactionPlainRow = Omit<TransactionViewRow, (typeof PROPOSAL_COLUMNS)[number]>;

/**
 * The reads of the list of transactions: a read that names a proposal column, to filter, sort, or group by it, reads
 * the view with the proposals, and every other read the view without them, which does not work the proposals out.
 * @param full - the view `transactions_list`.
 * @param plain - the view `transactions_plain`.
 * @returns the repository the service reads its list from.
 */
function withoutProposals(
  full: ReadRepository<TransactionViewRow>,
  plain: ReadRepository<TransactionPlainRow>,
): ReadRepository<TransactionViewRow> {
  const from = (...args: unknown[]) =>
    (JSON.stringify(args).includes('"proposal_') ? full : plain) as unknown as ReadRepository<TransactionViewRow>;
  return {
    name: full.name,
    columns: full.columns,
    find: (filter) => from(filter).find(filter),
    list: (options, total) => from(options).list(options, total),
    export: (options) => from(options).export(options),
    sum: (options) => from(options).sum(options),
    totals: (options) => from(options).totals(options),
    filled: (options) => from(options).filled(options),
    min: (column) => from(column).min(column),
    max: (column) => from(column).max(column),
    years: (column) => from(column).years(column),
    distinct: (columns) => from(columns).distinct(columns),
  };
}

/** A step of a statement: its rows, header first, and the field each header is read as. */
export type StatementStep = {
  name: string;
  /** The header, then the rows the step takes; values set by hand are columns of the step. */
  rows: string[][];
  /** Header -> field key; a header not listed is not read. */
  columns: Record<string, string>;
  /** The amount of a row includes its commission: the amount of the operation is stored without it. */
  amount_includes_commission?: boolean;
  /** Who paid that commission; the account of the row when left out. The other side's is not stored. */
  commission_paid_by?: CommissionPayer;
  /** The number in the file of each row the step takes, 1 for the first row after the header; the rows in order when left out. */
  positions?: number[];
};

export type StatementImportOptions = Omit<ImportOptions, 'columns'> & {
  institution_id: number;
  /** The account of the file: of the rows whose step sets no account and whose number names none. */
  account_id?: number;
  /** The card of the file, a card of its account: its rows without a currency take the currency of the card. */
  card_id?: number;
  file_name: string;
  /** The period the statement was made for; a side left out is the earliest or the latest date of the rows. */
  period?: { from?: string; to?: string };
  /** The format the statement was read by: its last use is set. */
  format_id?: number;
  /** The zone the file writes its dates and times in, a name of the catalog. Default `UTC`. */
  time_zone?: string;
  /** Which end of the file holds its oldest row. Default `auto`: the earlier of the first and the last date. */
  row_order?: RowOrder;
  /**
   * The rows of the file from its header row on, header first, as the file has them; `positions` of a step count
   * from its first row after the header. With them, the tables of the result hold these rows, not the rows of the steps.
   */
  file_rows?: string[][];
};

/** What one step of a statement import did with its rows. */
export type StepCounts = {
  name: string;
  imported: number;
  updated: number;
  changed: number;
  duplicates: number;
  failed: number;
};

/** What the rules with auto approval did with the transactions an import created. */
export type AutoApproval = {
  /** The transactions that got a record, the other sides of transfers too. */
  approved: number;
  ignored: number;
  /** The transactions a table refused: they stay on Pending. */
  failed: number;
  /** The approval it made, for its undo; none when every approval was refused. */
  approval_id: number | null;
};

export type StatementImportResult = ImportResult & {
  /** Stored operations whose values other than the status the file changed. */
  changed: number;
  /** The headers of the steps, then each such row; empty when none. */
  changedRows: string[][];
  /** The statement import the file was stored as; null when no row of the file was read. */
  statement_import_id: number | null;
  /** The counts of each step, in the order of the steps. */
  steps: StepCounts[];
  /** What the rules with auto approval did with the transactions the import created; null when they did nothing. */
  auto_approved: AutoApproval | null;
  /** The approved or ignored transactions the import moved to Pending, as it opened their review of the bank. */
  reviewed: number;
};

/** One import that wrote a transaction, with each field it wrote before and after; none for `created`. */
export type ImportHistoryEntry = Omit<StatementHistoryEntry, 'changes'> & {
  changes: { field: TransactionField; before: unknown; after: unknown }[];
};

/** The dates `statementDates` reads from a file. */
export type StatementDates = { dateFormat: string; from: string; to: string };

/** A transaction an import or its undo changed: before and after. */
export type TransactionChange = { before: TransactionDto; after: TransactionDto };

/** Carries the period issue out of the transaction of an import. */
const PERIOD_ISSUE: Issue = { field: 'period', message: errorPeriod };

/**
 * Transactions: every operation of an imported statement, stored on its account as the file has it and never
 * edited. They come only from an import: `importStatement` reads the file of an institution, `import` an own file.
 */
export class TransactionService extends ConvertedService<
  TransactionDto,
  TransactionInsert,
  Fields,
  never,
  TransactionSummary
> {
  protected fields: Fields;
  /**
   * Rows without a `bank_transaction_id` are the same when these are, by the date the file wrote; the time the file
   * wrote is compared in `sameRecord`.
   */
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

  /** Transactions are never edited, so no field is changed by a batch update. */
  protected get batchFields(): string[] {
    return [];
  }

  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  /** The transactions the running statement import wrote so far: never a duplicate of a row of the same import. */
  private readonly callWritten = new Set<number>();
  /** The rows the running write was given: the rows of the file that were read. */
  private readRows: TransactionInsert[] = [];
  /** What the running write did to each transaction it created, updated, or changed, with its account. */
  private writtenRows: (StatementWrite & { account_id: number })[] = [];
  /** The file rows of the rows of the running step; none when its rows are those of the file. */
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
    // The core service reads the table's and the converted columns of the view, so the view is narrowed here.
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

  /** Sets the last use of a statement format; the formats service passes it in, as it knows transactions. */
  private markFormatUsed: (id: number) => void = () => undefined;

  /**
   * Gives the import what sets the last use of a format.
   * @param markUsed - sets the last use of the format of this id to now.
   */
  setFormatsSource(markUsed: (id: number) => void): void {
    this.markFormatUsed = markUsed;
  }

  /** The codes of the catalog. */
  private catalogCodes(): Set<string> {
    return new Set(this.currencies.list({ size: ALL }).items.map((currency) => currency.code));
  }

  /** What the rows of the running import are checked against, read once per import; none outside one. */
  private importLookups: {
    catalog: Set<string>;
    accounts: Map<number, AccountChoice>;
    clock: ImportClock;
    moments: Map<string, string>;
  } | null = null;

  /** What a row is checked against: that of the running import, or read now. */
  private lookups() {
    return (
      this.importLookups ?? {
        catalog: this.catalogCodes(),
        accounts: new Map(this.accounts.choices().map((account) => [account.id, account])),
        clock: this.clock(),
        moments: new Map<string, string>(),
      }
    );
  }

  /** The current moment and tomorrow of the computer, which no row may be after. */
  private clock(): ImportClock {
    const now = this.now();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { now: `${now.toISOString().slice(0, 19)}Z`, tomorrow: localDate(tomorrow) };
  }

  /**
   * The moment in UTC of a date and a time of the bank read in a zone, as `YYYY-MM-DDTHH:mm:ssZ`; worked out once per
   * import, for the check of the row and for the row itself.
   */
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

  /**
   * What callers may send: an own file names the account by its institution, name, and number; a statement file
   * also by `card_number` when no account is given.
   */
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

  /**
   * Imports the file of an institution, read by its steps: every row a step takes is a transaction. The account of a
   * row is the one its step sets, else the account of the card of the institution its `card_number` names, else the
   * account of the institution its `account_number` names, else the account of the file; no account is created. A step
   * may also set an account of Cash or of a crypto exchange, the other side of its rows. Duplicates are found against the transactions stored before the call: rows of one call are never
   * duplicates of each other. Statements of the read period are added; the whole import is one database
   * transaction and one statement import, at whose end the order of transactions is worked out again, and then the
   * approver is given the transactions the import created.
   * @param steps - the steps, each with its rows, header first, and its columns.
   * @param options - the institution, the account of the file, the file name, the period, the format, and the formats.
   * @returns the counts of the import and of each step, or the issue that rejected it.
   */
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
      // A column the step does not map is not read.
      const keys = header.map((h) => step.columns[h] ?? '');
      const [setAt, cardAt, numberAt] = ['account_id', 'card_number', 'account_number'].map((key) => keys.indexOf(key));
      return { step, header, rows, keys, setAt, cardAt, numberAt };
    });
    // An account a step sets is one of the institution, or holds the other side of the rows.
    for (const { step, rows, setAt } of read) {
      if (setAt < 0) continue;
      for (const id of new Set(rows.map((row) => (row[setAt] ?? '').trim()).filter(Boolean))) {
        // An account deleted after the format was saved is named by the step that still sets it.
        const account = this.accounts.get(Number(id));
        if (!account) return { ok: false, issues: [{ field: 'account_id', message: errorStepAccountGone(step.name) }] };
        const own = account.institution_id === institution.id;
        if (!own && !takesOtherSide(this.institutions.get(account.institution_id)?.kind))
          return { ok: false, issues: [{ field: 'account_id', message: errorStepAccount }] };
      }
    }

    // The account of each row: the one its step sets, the one of its card, the one its number names, or the
    // account of the file.
    const cardsOfInstitution = this.cards.choices().filter((card) => card.institution_id === institution.id);
    /** The cell of the account of a row, and the card that named it, when one did. */
    const accountCell = (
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
    /** By the card whose last four digits end the cell, closed cards included; of several, the only active one. */
    const cardAccountCell = (cell: string): { cell: string; card?: CardChoice } => {
      const digits = cell.replace(/\D/g, '');
      if (digits.length < 4) return { cell: noAccountCell(errorCardNumberDigits) };
      const lastFour = digits.slice(-4);
      const matching = cardsOfInstitution.filter((card) => card.last_four === lastFour);
      const active = matching.filter((card) => card.status === 'active');
      const one = matching.length === 1 ? matching[0] : active.length === 1 ? active[0] : undefined;
      if (one) return { cell: String(one.account_id), card: one };
      return { cell: noAccountCell(matching.length > 1 ? errorSeveralCards(lastFour) : errorCardNotFound(cell)) };
    };
    /** By the account number or IBAN, as `accountsByNumber` finds it; of several, the only active one. */
    const numberAccountCell = (cell: string): string => {
      const matching = accountsByNumber(ofInstitution, cell);
      const active = matching.filter((account) => account.status === 'active');
      const one = matching.length === 1 ? matching[0] : active.length === 1 ? active[0] : undefined;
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
    // The listeners are told once, after every step and the rows of the statements are written.
    this.deferredWritten = [];
    this.reviewedBy();
    try {
      return inTransaction(this.transact, () => {
        let created: number[] = [];
        const done = this.order.moving((): Result<StatementImportResult> => {
          const results: ImportResult[] = [];
          /** The rows of the file each step failed, skipped as duplicates, and changed, by their number in the file. */
          const fileTables: FileTables = { failed: [], duplicates: [], changed: [] };
          const readRows: TransactionInsert[] = [];
          const written: (StatementWrite & { account_id: number })[] = [];
          try {
            for (const [stepIndex, { step, header, rows, keys, setAt, cardAt, numberAt }] of read.entries()) {
              this.stepPositions = rowPositions[stepIndex];
              // A time from its own column, or else from the date cell.
              const dateAt = keys.indexOf('date');
              const timeFromDate = !keys.includes('time') && dateAt >= 0;
              // The currency of a row: its cell, else the currency of the card that named its account.
              const currencyAt = keys.indexOf('original_currency');
              const readCells = (row: string[], index: number) => {
                const cells = header.map((_, i) => row[i] ?? '');
                const time = timeFromDate ? [readTimeAfterDate(row[dateAt] ?? '') ?? ''] : [];
                const account = accountCell(row, setAt, cardAt, numberAt);
                const currency =
                  (currencyAt >= 0 ? (row[currencyAt] ?? '').trim() : '') || account.card?.currency || '';
                const position = options.file_rows ? [String(step.positions?.[index] ?? index + 1)] : [];
                return [...cells, account.cell, currency, ...time, ...position];
              };
              const mapping = Object.fromEntries(
                header.map((h, i) => [
                  h,
                  ROW_ACCOUNT_FIELDS.includes(keys[i]) || keys[i] === 'original_currency' ? '' : keys[i],
                ]),
              );
              const added = [
                ACCOUNT_ID_CELL,
                CURRENCY_CELL,
                ...(timeFromDate ? [TIME_CELL] : []),
                ...(options.file_rows ? [POSITION_CELL] : []),
              ];
              const addedColumns = {
                [ACCOUNT_ID_CELL]: 'account_id',
                [CURRENCY_CELL]: 'original_currency',
                ...(timeFromDate ? { [TIME_CELL]: 'time' } : {}),
              };
              this.commissionPayer =
                step.amount_includes_commission === true ? (step.commission_paid_by ?? 'this-account') : null;
              this.readsTrades = keys.includes('bank_quantity');
              this.fileRows = step.positions;
              try {
                const result = this.importRows([[...header, ...added], ...rows.map(readCells)], {
                  ...options,
                  dateFormat,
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
                // One by one: a long step has more rows than a call takes arguments.
                for (const row of this.readRows) readRows.push(row);
                for (const write of this.writtenRows) {
                  written.push(write);
                  this.callWritten.add(write.transaction_id);
                }
                this.readRows = [];
                this.writtenRows = [];
              }
            }
          } finally {
            // Cleared also when the import throws, so the next one never starts with these transactions.
            this.callWritten.clear();
          }
          // The period is in the dates of the file.
          const dates = readRows.map((row) => row.date).sort();
          const period = {
            from: options.period?.from || dates[0],
            to: options.period?.to || dates[dates.length - 1],
          };
          if (dates.length > 0 && (period.from > dates[0] || period.to < dates[dates.length - 1]))
            return { ok: false, issues: [PERIOD_ISSUE] };
          // A file with a read row is a statement import, with a statement of each account it has rows of.
          const statementImportId =
            dates.length > 0
              ? this.statements.record({
                  file_name: options.file_name,
                  institution_id: institution.id,
                  statements: [...new Set(readRows.map((row) => row.account_id))].map((accountId) => ({
                    account_id: accountId,
                    period,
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
          const writtenIds = [...new Set(this.deferredWritten ?? [])];
          this.deferredWritten = null;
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
      this.deferredWritten = null;
    }
  }

  /** The transactions the running statement import wrote, told to the listeners once it is done; none outside one. */
  private deferredWritten: number[] | null = null;

  /** The place in the file of each row of the running step of a statement import, from the oldest row. */
  private stepPositions: number[] = [];

  /**
   * The place in the file of every row of every step, counted from the oldest row, 1 first.
   * @param read - the steps with their rows and the keys of their columns.
   * @param dateFormat - the date format of the file.
   * @param order - which end of the file holds its oldest row; `auto` reads it from the first and the last date.
   * @returns the place of each row of each step, in the order of the rows of the step.
   */
  private statementPositions(
    read: { step: StatementStep; rows: string[][]; keys: string[] }[],
    dateFormat: string,
    order: RowOrder,
  ): number[][] {
    // The numbers of the rows of a step grow: a step keeps the rows of the file in their order.
    const numbered = read.map(({ step, rows }) => rows.map((_, i) => step.positions?.[i] ?? i + 1));
    let last = 0;
    for (const numbers of numbered) for (const number of numbers) if (number > last) last = number;
    const newestFirst =
      order === 'newest-first' || (order === 'auto' && this.endsNewestFirst(read, numbered, dateFormat));
    return numbered.map((numbers) => numbers.map((number) => (newestFirst ? last + 1 - number : number)));
  }

  /**
   * The first dated row of the file is not older than its last dated row; none of them when no row has a date.
   * Only the rows from each end of each step up to its first date are read.
   */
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

  /** The zone the running statement import reads dates and times in; none outside one. */
  private importZone: string | null = null;

  /** Who paid the commission the amounts of the running step of a statement import include; none when they do not. */
  private commissionPayer: CommissionPayer | null = null;

  /** Whether the running step of a statement import reads quantities: each of its rows is a trade. */
  private readsTrades = false;

  /**
   * Why the period given to a statement import cannot be: a side that is not a `YYYY-MM-DD` date, or a start after
   * the end.
   * @param period - the period; a side left out is taken from the rows.
   * @returns the issue, or none.
   */
  private periodIssue(period: StatementImportOptions['period']): Issue | undefined {
    const sides = [period?.from, period?.to].filter((side): side is string => Boolean(side));
    if (sides.some((side) => readDate(side, DEFAULT_DATE_FORMAT) !== side))
      return { field: 'period', message: errorPeriodDate };
    if (period?.from && period.to && period.from > period.to) return { field: 'period', message: errorPeriodOrder };
    return undefined;
  }

  /**
   * The date format a statement import reads the steps with and the earliest and the latest date of their rows.
   * Writes nothing.
   * @param steps - the steps, each with its rows, header first, and its columns.
   * @param options - the date format; a format left out is guessed as the import guesses it.
   * @returns the format and the dates; `null` when no row has a date that reads.
   */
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

  /**
   * The amount of each row of a step as a statement import stores it: with the commission taken out when the amount
   * of the step includes it. The number format is guessed from the amount column, as the import guesses it; the
   * currency of the commission is checked only by the import. Writes nothing.
   * @param step - the step, with its rows, header first, and its columns.
   * @returns the amount of each data row; `null` for a row whose amount or commission does not read, or whose
   * commission, paid by the other side, is larger than its amount.
   */
  statementAmounts(step: StatementStep): (number | null)[] {
    const [header = [], ...rows] = step.rows;
    const columnOf = (key: string) => header.findIndex((h) => step.columns[h] === key);
    const [amountAt, commissionAt] = [columnOf('original_amount'), columnOf('bank_commission_amount')];
    const cellOf = (row: string[], at: number) => (at < 0 ? '' : importCell(row[at]));
    const format = guessNumberFormat(rows.map((row) => cellOf(row, amountAt)));
    return rows.map((row) => {
      const amount = readNumber(cellOf(row, amountAt), format);
      if (amount === undefined) return null;
      const commission = cellOf(row, commissionAt);
      if (step.amount_includes_commission !== true || commission === '') return amount;
      const read = readAmountCell(commission, format);
      if (read === undefined) return null;
      return withoutCommission(amount, read.amount, step.commission_paid_by ?? 'this-account') ?? null;
    });
  }

  /**
   * Imports an own file as `ImportService.import` does, as one database transaction, at whose end the order of
   * transactions is worked out again.
   * @param data - rows where the first row is the header and the rest are data rows.
   * @param options - column mapping and formats of the file.
   * @returns the counts of the import, as `ImportService.import` gives them.
   */
  override import(data: string[][], options: ImportOptions = {}): ImportResult {
    return this.order.moving(() => super.import(data, options));
  }

  /**
   * An own file names the account of a row by its institution, type, name, and last four digits, as Balances
   * writes it. The row gets the stored account they name; a row that names none, or several, fails. Nothing is added.
   */
  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = []] = data;
    this.importLookups = null;
    this.importLookups = this.lookups();
    try {
      if (header.includes(ACCOUNT_ID_CELL)) return super.importRows(data, opts);
      return this.importOwnRows(data, opts);
    } finally {
      this.importLookups = null;
    }
  }

  /** The import of an own file: the account of a row is the one its account columns name. */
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

  /**
   * The account of a row is found, and the currency fits it: the currency of an account with one, a currency of
   * the catalog on any other. An amount and its currency are set together. A row of a step that reads quantities has a
   * quantity other than 0 and an asset.
   */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = [...super.rowIssues(row), ...this.futureIssues(row)];
    const { accounts } = this.lookups();
    const account = accountOfCell(row.account_id, (id) => accounts.get(id) ?? null);
    if (!account.ok) return [...issues, ...account.issues];
    issues.push(...this.currencyIssues(account.data, row.original_currency as string | undefined));
    if (this.readsTrades) {
      if (row.bank_quantity == null) issues.push({ field: 'bank_quantity', message: errorQuantityRequired });
      else if (row.bank_quantity === 0) issues.push({ field: 'bank_quantity', message: errorQuantityZero });
      else if (!row.bank_asset) issues.push({ field: 'bank_asset', message: errorAssetRequired });
    }
    // A commission is taken out of an amount only in the currency of the amount; a zero one takes nothing out.
    if (this.commissionPayer) {
      const commission = row.bank_commission_amount as AmountCell | null | undefined;
      const theirs = commission?.currency ?? (row.bank_commission_currency as string | null | undefined);
      const ours = (row.original_currency as string | undefined) || account.data.currency;
      if (commission && commission.amount !== 0 && theirs && ours && theirs !== ours)
        issues.push({ field: 'bank_commission_amount', message: errorCommissionCurrency(theirs, ours) });
      else if (commission && typeof row.original_amount === 'number') {
        const { original_amount: amount } = row;
        if (withoutCommission(amount, commission.amount, this.commissionPayer) === undefined)
          issues.push({
            field: 'bank_commission_amount',
            message: errorCommissionLarger(Math.abs(commission.amount), amount),
          });
      }
    }
    // A currency an amount cell writes after the amount is one of the catalog, as one in its own column is.
    const { catalog } = this.lookups();
    for (const key of ['bank_counterparty_amount', 'bank_commission_amount'] as const) {
      const cell = row[key] as AmountCell | null | undefined;
      if (cell && typeof cell === 'object' && cell.currency && !catalog.has(cell.currency))
        issues.push({ field: key, message: errorUnsupportedCurrency(cell.currency) });
    }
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
    // A commission without a currency is in the currency of the transaction; a currency needs a commission.
    const commission = row.bank_commission_amount as AmountCell | null | undefined;
    if (commission == null && row.bank_commission_currency)
      issues.push({
        field: 'bank_commission_amount',
        message: errorWithCurrency('bank_commission_currency', 'bank_commission_amount'),
      });
    return issues;
  }

  /**
   * A row with a time is not after the current moment, one without a time is not after tomorrow of the computer.
   * @param row - the parsed row.
   */
  private futureIssues(row: Record<string, unknown>): Issue[] {
    const { date, time } = row;
    if (typeof date !== 'string') return [];
    const { now, tomorrow } = this.importLookups?.clock ?? this.clock();
    if (typeof time === 'string' && time) {
      // Both are `YYYY-MM-DDTHH:mm:ssZ`, so they compare as text.
      return this.momentOf(date, time, this.importZone ?? UTC) > now
        ? [{ field: 'time', message: errorFutureTime(date, time) }]
        : [];
    }
    return date > tomorrow ? [{ field: 'date', message: errorFutureDate(date) }] : [];
  }

  /**
   * Why a row cannot be in a currency on an account.
   * @param account - the account of the row.
   * @param currency - the currency of the row; none when the file has none.
   */
  private currencyIssues(account: AccountDto, currency: string | undefined): Issue[] {
    const field = 'original_currency';
    if (!currency) return account.currency ? [] : [{ field, message: errorCurrencyRequired }];
    const { catalog } = this.lookups();
    if (!catalog.has(currency)) return [{ field, message: errorUnsupportedCurrency(currency) }];
    const issue = accountCurrencyIssue(account.currency, currency);
    return issue ? [issue] : [];
  }

  /**
   * A row takes the currency of its account, and the currency an amount cell writes after the amount; a row of an
   * ignored transaction is ignored now.
   */
  protected override completeRows(rows: Record<string, unknown>[], indexes: number[] = []): Record<string, unknown>[] {
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const now = Math.floor(this.now().getTime() / 1000);
    return rows.map(({ ignored, ...row }, at) => {
      const out: Record<string, unknown> = { ...row, account_id: Number(row.account_id) };
      const position = this.stepPositions[indexes[at]];
      if (position !== undefined) out.statement_position = position;
      if (ignored === true) out.ignored_at = now;
      // The date and the time are those of the bank; the moment of a row with a time is read in the zone of the import.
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
      // The amount of the operation is the amount as the money moves, with the commission taken out of it.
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

  /**
   * Writes imported transactions. A row with a `bank_transaction_id` is the stored transaction of its account, id,
   * and currency: the same values are a duplicate, another status only is written and counted as updated, any other
   * change writes every value and is counted as changed. Rows of one file that share that key, and rows without an
   * id, are counted as the records of other tables are.
   */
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
    // A key that several stored transactions share names none of them: such a row is counted as one without an id.
    const withId = candidates.filter((row) => (storedCount.get(keyOf(row)) ?? 0) <= 1);
    const byId = new Set(withId);
    const plain = rows.filter((row) => !byId.has(row));
    const fresh: TransactionInsert[] = [];
    const duplicates: TransactionInsert[] = [];
    const changed: TransactionInsert[] = [];
    /** What each given row was written as. */
    const writtenAs = new Map<TransactionInsert, TransactionDto>();
    /** What was done to the transaction of each written row: none for a created one. */
    const operations = new Map<TransactionInsert, StatementWrite>();
    let updated = 0;
    /** The transactions an import changed, before and after. */
    const changes: TransactionChange[] = [];
    for (const row of withId) {
      const stored = storedByKey.get(keyOf(row));
      if (!stored) {
        fresh.push(row);
        continue;
      }
      const differs = this.differing(row, stored);
      if (differs.length === 0) {
        duplicates.push(row);
        continue;
      }
      // Only the values the row gives: a file that maps fewer columns erases nothing.
      const values = Object.fromEntries(
        differs.map((key) => [key, (row as Record<string, unknown>)[key]]),
      ) as Partial<TransactionInsert>;
      writtenAs.set(row, this.repository.update([stored.id], values).updated[0]);
      // A new status or values the transaction lacked only fill it; another stored value is a change by the bank.
      const kept = stored as Record<string, unknown>;
      const fills = differs.every((key) => key === 'bank_status' || kept[key] === null || kept[key] === undefined);
      if (fills) updated += 1;
      else {
        changed.push(row);
        changes.push({ before: stored, after: writtenAs.get(row) as TransactionDto });
      }
      operations.set(row, {
        transaction_id: stored.id,
        operation: fills ? 'updated' : 'changed',
        changes: changesOf(differs, stored, values),
      });
    }
    const inserted = fresh.length > 0 ? this.repository.insertNew(fresh) : [];
    fresh.forEach((row, index) => writtenAs.set(row, inserted[index]));
    void onDuplicate;
    // A row without an id is the stored transaction it copies; one that only adds values that transaction lacks
    // fills them, one with any other value is a duplicate. Rows of one file are never copies of each other: no such
    // row pairs with a transaction another row of the file created or updated.
    const writtenByFile = new Set([...writtenAs.values()].map((dto) => dto.id).concat([...this.callWritten]));
    const { fresh: plainFresh, stored: copies } =
      plain.length > 0 ? this.pairWithStored(plain, writtenByFile) : { fresh: [], stored: [] };
    const plainDuplicates: TransactionInsert[] = [];
    for (const [row, stored] of copies) {
      const differs = this.differing(row, stored);
      const kept = stored as Record<string, unknown>;
      if (differs.length === 0 || differs.some((key) => kept[key] !== null && kept[key] !== undefined)) {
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
      // In the order of the given rows.
      rows: rows.flatMap((row) => {
        const dto = writtenAs.get(row);
        return dto ? [dto] : [];
      }),
      changed,
    };
  }

  /**
   * The values an imported row gives otherwise than a stored transaction. A value the row does not give never
   * differs.
   * @param row - the imported row.
   * @param stored - the stored transaction of its key.
   * @returns the keys of the fields that differ.
   */
  private differing(row: TransactionInsert, stored: TransactionDto): string[] {
    const given = row as Record<string, unknown>;
    const kept = stored as Record<string, unknown>;
    return Object.keys(this.fields).filter((key) => {
      const a = given[key];
      const b = kept[key] ?? null;
      if (a === null || a === undefined) return false;
      return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) > 1e-9 : a !== b;
    });
  }

  /** The time the file wrote of two rows is compared only when both have one. */
  protected override sameRecord(imported: TransactionInsert, stored: TransactionDto): boolean {
    return imported.time == null || stored.time == null || imported.time === stored.time;
  }

  /**
   * A transaction with its records counted, what they add up to, and its status by them alone: a transaction with an
   * open review is approved. Not listed in `methods`: `TransactionLinkService` reads it.
   * @param id - the transaction.
   * @returns the transaction; none for an unknown id.
   */
  statusOf(id: number): (TransactionDto & TransactionStatusColumns) | null {
    return this.statusRows([id])[0] ?? null;
  }

  /**
   * `statusOf` of several transactions in one read. Not listed in `methods`.
   * @param ids - the transactions.
   * @returns a row per transaction found.
   */
  statusesOf(ids: number[]): (TransactionDto & TransactionStatusColumns)[] {
    return this.statusRows(ids);
  }

  /**
   * The status columns of transactions as the pages show them, by the view `transactions_list`: one with an open review
   * is pending. Not listed in `methods`.
   * @param ids - the transactions.
   * @returns the columns by the id of each transaction found.
   */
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

  /**
   * The description the bank gave transactions, for the export of records made of them. Not listed in `methods`.
   * @param ids - the transactions.
   * @returns the description by the id of the transaction; only the id and the description are read.
   */
  descriptions(ids: number[]): Map<number, string | null> {
    const rows = this.repository.sum({
      oneOf: [{ column: 'id', values: ids }],
      column: 'id',
      groupBy: ['id', 'bank_description'],
    });
    return new Map(rows.map((row) => [row.id, row.bank_description]));
  }

  /**
   * Marks the selected transactions ignored, by the clock of the service. A transaction with records is skipped; one
   * already ignored keeps the time it was ignored at.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns how many were ignored, and how many were skipped for their records.
   */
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

  /**
   * Ends the ignore of the selected transactions.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns how many were ignored and are not any more.
   */
  restore(selection: TableSelection<TransactionSelectionFilter, TransactionDto>): { restored: number } {
    const ids = this.statusRows(this.selectedIds(selection))
      .filter((row) => row.status === 'ignored')
      .map((row) => row.id);
    if (ids.length === 0) return { restored: 0 };
    return { restored: this.repository.update(ids, { ignored_at: null }).updated.length };
  }

  /**
   * How many transactions of the filter have each status, for the tabs of Reconciliation.
   * @param filter - the filters of `list`; its own `status` is left out.
   * @returns the count of each status.
   */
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

  /** The view `transactions_list`, whose rows have the status columns. */
  private statusView(): ReadRepository<TransactionListRow> {
    return this.readRepository as unknown as ReadRepository<TransactionListRow>;
  }

  /**
   * The status columns of transactions, worked out from their own records alone, whatever review is open: ignored
   * while ignored, approved when the records add up to the amount at two decimals.
   * @param ids - the transactions.
   * @returns a row per transaction found.
   */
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
      const approved = sum !== undefined && roundCents(sum.adds) === roundCents(row.original_amount);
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

  /**
   * The imports that wrote a transaction, newest first, each with the fields it wrote before and after.
   * @param id - the transaction.
   */
  history(id: number): ImportHistoryEntry[] {
    return this.statements.historyOf(id) as ImportHistoryEntry[];
  }

  /**
   * Writes values of transactions back as the undo of an import does: as a change by an import, so their
   * converted amounts and the order of transactions are worked out again.
   * @param values - the values of each transaction by its id.
   */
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

  /** Called before transactions are deleted, with their ids. */
  private readonly deletingListeners: ((ids: number[]) => void)[] = [];
  /** Called after an import or its undo wrote transactions. */
  private readonly writtenListeners: ((ids: number[]) => void)[] = [];
  /** Called after an import or its undo changed transactions. */
  private readonly changedListeners: ((changes: TransactionChange[]) => void)[] = [];
  /** The records made of transactions, which the links service knows. */
  private records: TransactionRecordsSource = { counts: () => [], added: () => [] };

  /**
   * Adds a listener that is told which transactions are about to be deleted, in the database transaction of the
   * delete: what still points at them goes first.
   * @param listener - called with the ids of the transactions.
   */
  onDeleting(listener: (ids: number[]) => void): void {
    this.deletingListeners.push(listener);
  }

  /**
   * Adds a listener that is told which transactions an import or the undo of one wrote, created or changed, in the
   * database transaction of the write.
   * @param listener - called with the ids of the transactions.
   */
  onWritten(listener: (ids: number[]) => void): void {
    this.writtenListeners.push(listener);
  }

  /** The transactions with a proposal any of whose matches is of one of the kinds; none until a source is set. */
  private proposalKinds: (kinds: string[]) => number[] = () => [];

  /**
   * Sets what the filter `proposal` reads: the proposals are worked out by `ProposalService`, which sets it.
   * @param source - the ids of the transactions with a match of any of the kinds, tables and `ignore`.
   */
  setProposalKinds(source: (kinds: string[]) => number[]): void {
    this.proposalKinds = source;
  }

  /** Approves the transactions an import created; nothing until an approver is set. */
  private approveImported: (created: number[]) => AutoApproval | null = () => null;

  /**
   * Sets what approves the transactions a statement import created, at its end and in its database transaction:
   * `ProposalService`, which sets it, knows the rules.
   * @param source - given the ids of the created transactions; answers what it did, or null when it did nothing.
   */
  setImportApprover(source: (created: number[]) => AutoApproval | null): void {
    this.approveImported = source;
  }

  /** How many reviews of the bank the writes opened since it was asked last; none until a source is set. */
  private reviewedBy: () => number = () => 0;

  /**
   * Sets what counts the reviews of the bank an import opens: `ProposalService`, which sets it, opens them.
   * @param source - answers how many it opened since it was asked last.
   */
  setReviewCounter(source: () => number): void {
    this.reviewedBy = source;
  }

  /** The transactions of approvals and of rules; none until a source is set. */
  private approved: ApprovedSource = () => [];

  /** What the approvals say of transactions; nothing until a source is set. */
  private approvalMarks: (ids: number[]) => Map<number, ApprovalMark> = () => new Map();

  /**
   * Sets what the filters of the approval and the listed rows read: `ApprovalService`, which sets it, knows what each
   * approval did.
   * @param source - the ids of the transactions of any of the approvals, of any of the rules, and of a source.
   * @param marks - the mark of each of the transactions whose approval still holds.
   */
  setApprovedSource(source: ApprovedSource, marks: (ids: number[]) => Map<number, ApprovalMark>): void {
    this.approved = source;
    this.approvalMarks = marks;
  }

  /**
   * Converts the written transactions, then tells the listeners which they are; during a statement import, once the
   * import is done.
   */
  protected override afterWrite(rows: TransactionDto[]): void {
    super.afterWrite(rows);
    const ids = rows.map((row) => row.id);
    // One by one: a long step has more rows than a call takes arguments.
    if (this.deferredWritten) for (const id of ids) this.deferredWritten.push(id);
    else this.tellWritten(ids);
  }

  /** Tells the listeners which transactions were written. */
  private tellWritten(ids: number[]): void {
    for (const listener of this.writtenListeners) listener(ids);
  }

  /**
   * Adds a listener that is told which transactions an import or the undo of one changed.
   * @param listener - called with each transaction before and after the change.
   */
  onChanged(listener: (changes: TransactionChange[]) => void): void {
    this.changedListeners.push(listener);
  }

  /**
   * Gives `relations` and the status what reads the records made of transactions, which this service does not know.
   * @param source - the counts of the records per table, and what each record adds.
   */
  setRecordsSource(source: TransactionRecordsSource): void {
    this.records = source;
  }

  /** Tells the listeners that transactions changed. */
  private tellChanged(changes: TransactionChange[]): void {
    for (const listener of this.changedListeners) listener(changes);
  }

  /**
   * Deletes a transaction and, first, what its listeners delete with it, in one database transaction, at whose end
   * the order of transactions is worked out again.
   * @param id - the transaction.
   */
  override delete(id: number): Result<DeleteResult> {
    return inTransaction(this.transact, () =>
      this.order.moving(() => {
        for (const listener of this.deletingListeners) listener([id]);
        return super.delete(id);
      }),
    );
  }

  /**
   * Deletes the selected transactions and, first, what their listeners delete with them, in one database
   * transaction, at whose end the order of transactions is worked out again.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   */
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

  /**
   * The records made of the selected transactions, per table, and the statement imports that wrote them, with their
   * numbers: what the warning of a delete and the details of a transaction name.
   * @param selection - a transaction, or explicit id list, or filter DTO with optional `excludeIds`.
   * @returns one entry per table that has any.
   */
  override relations(selection: number | TableSelection<TransactionSelectionFilter, TransactionDto>): Relation[] {
    const ids = typeof selection === 'number' ? [selection] : this.selectedIds(selection);
    const count = ids.length > 0 ? this.statements.importIdsOf({ transactionIds: ids }).length : 0;
    return [...this.recordCounts(ids), ...(count > 0 ? [{ table: 'statement_imports', count, currencies: [] }] : [])];
  }

  /**
   * The records made of the transactions, per table, without the statement imports `relations` also counts.
   * @param ids - the transactions.
   * @returns one entry per table that has any.
   */
  recordCounts(ids: number[]): Relation[] {
    return this.records.counts(ids);
  }

  /** Lists transactions; each row also has its account and the institution of that account. */
  override list(options: TransactionListOptions = {}): TransactionListResult {
    const { withProposals = true, ...rest } = options;
    const result = super.list(
      rest as Parameters<ConvertedService<TransactionDto, TransactionInsert, Fields>['list']>[0],
    );
    const items = withAccountColumns(this.withStatus(result.items), this.accounts);
    const proposed = withProposals ? this.withProposal(items) : items.map((item) => ({ ...item, proposal: null }));
    return { ...result, items: this.withApproval(proposed) as TransactionListResult['items'] };
  }

  /** Listed rows with what their approval says: one approved or ignored without an approval is of the user. */
  private withApproval<R extends { id: number } & TransactionStatusColumns>(rows: R[]): (R & ApprovalColumns)[] {
    const marks = this.approvalMarks(rows.filter((row) => row.status !== 'pending').map((row) => row.id));
    return rows.map((row) => ({
      ...row,
      approval_source: row.status === 'pending' ? null : (marks.get(row.id)?.source ?? 'manual'),
      approval_edited: marks.get(row.id)?.edited ?? false,
    }));
  }

  /**
   * Listed rows with their proposal as one value: rows read without it get it from the options that count of the
   * rows that can have one, the pending ones without records and those with an open review, read for them alone.
   * @param rows - listed rows.
   */
  private withProposal<R extends { id: number }>(rows: R[]): (R & { proposal: TransactionProposal | null })[] {
    if (rows.length === 0) return [];
    const fromView = rows.every((row) => 'proposal_level' in row);
    const open = fromView
      ? []
      : (rows as (R & Partial<TransactionStatusColumns & TransactionReviewColumn>)[])
          .filter((row) => row.review || ((row.status ?? 'pending') === 'pending' && (row.records ?? 0) === 0))
          .map((row) => row.id);
    // The options of the open rows alone, and of each its proposal, by the rule of `transaction_proposals`.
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

  /**
   * Rows listed without a currency, read from the table, with the status columns of the view; rows read from the
   * view already have them.
   * @param rows - listed rows.
   * @returns the rows with their status.
   */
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

  /** The columns with a value in at least one transaction that the filters of `list`, its own included, match. */
  override filledColumns(options: TransactionListOptions = {}): string[] {
    return super.filledColumns(
      options as Parameters<ConvertedService<TransactionDto, TransactionInsert, Fields>['filledColumns']>[0],
    );
  }

  /**
   * The ids of the accounts of every transaction, as text, whatever its year or the list's filters.
   * @param column - `account_id`; any other column as the table answers it.
   */
  override options(column: string): string[] {
    if (column !== 'account_id') return super.options(column);
    return this.repository.distinct(['account_id']).map((row) => String(row.account_id));
  }

  /**
   * The flow filter reads the sign of the amount; the account type and institution filters limit transactions to
   * the accounts they match; search also finds a transaction by the name of its institution and of its account.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: FilterDtoOf<Fields> & TransactionFilters): FilterOptions<TransactionDto> {
    return this.transactionFilter(filter, false);
  }

  /** The list view has the status of each transaction: its status filter reads that column. */
  protected override toViewFilter(filter: object): FilterOptions<TransactionDto & ConvertedColumns> {
    return this.transactionFilter(filter, true);
  }

  /**
   * The filter of the table or of the list view. The table has no status: there the status filter is the ids the
   * view gives for it.
   * @param filter - service filter DTO.
   * @param view - true for the list view.
   */
  private transactionFilter(
    filter: FilterDtoOf<Fields> & TransactionFilters,
    view: boolean,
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
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    if (ids?.length) options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids }];
    if (statuses?.length && view) {
      const byStatus = { column: 'status', values: statuses } as unknown as OneOfSpec<TransactionDto>;
      options.oneOf = [...(options.oneOf ?? []), byStatus];
    } else if (statuses?.length) {
      const [currency] = this.currencies.defaultCodes();
      // Only the ids: one group per transaction of the status.
      const ids = this.statusView()
        .sum({ filter: { currency }, oneOf: [{ column: 'status', values: statuses }], column: 'id', groupBy: ['id'] })
        .map((row) => row.id);
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    if (proposals?.length) {
      const ids = this.proposalKinds(proposals);
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    if (approvalIds?.length || approvalRuleIds?.length) {
      const ids = this.approved({ approvalIds, ruleIds: approvalRuleIds });
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    const [source] = new Set(sources).size === 1 ? (sources ?? []) : [];
    if (source) {
      const auto = new Set(this.approved({ source: 'auto' }));
      // The user approved or ignored what no automatic approval holds for, also without an approval.
      const ids = this.settledIds({}).filter((id) => auto.has(id) === (source === 'auto'));
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    if (days?.from || days?.to) {
      const ids = this.settledIds(days);
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    const byProposal = [
      ...(levels?.length ? [{ column: 'proposal_level', values: levels }] : []),
    ] as unknown as OneOfSpec<TransactionDto>[];
    if (byProposal.length > 0 && view) options.oneOf = [...(options.oneOf ?? []), ...byProposal];
    else if (byProposal.length > 0) {
      const [currency] = this.currencies.defaultCodes();
      const ids = this.statusView()
        .sum({ filter: { currency }, oneOf: byProposal, column: 'id', groupBy: ['id'] })
        .map((row) => row.id);
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    const directions = new Set(flow ?? []);
    const ranges = [...(options.ranges ?? [])];
    if (directions.size === 1)
      ranges.push({ column: 'original_amount', ...(directions.has('in') ? { gte: 0 } : { lt: 0 }) });
    return accountSearch({ ...options, ranges: ranges.length > 0 ? ranges : undefined }, this.accounts);
  }

  /**
   * The transactions approved or ignored within days.
   * @param days - the first and the last local day, both counted; one left out is open.
   */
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

  /** Sorting by account orders transactions by institution name, then account name, then shown number. */
  protected override toRepoSort(sortBy?: keyof TransactionDto, sortOrder?: 'asc' | 'desc'): SortSpec<TransactionDto>[] {
    return sortByAccount(super.toRepoSort(sortBy, sortOrder), this.accounts);
  }

  /**
   * The number of the matching transactions, with money in and money out in the chosen currency when the summary is
   * asked for: one read of `transactions_list` grouped by `direction`.
   */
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
      // `|| 0`: money out of no transaction is 0, not -0.
      return {
        totalAmount: sign * (group?.sum ?? 0) || 0,
        currency,
        unconverted: count - (group?.filled ?? 0),
        count,
      };
    };
    const summary = { in: part('in', 1), out: part('out', -1) };
    return { count: summary.in.count + summary.out.count, summary };
  }

  /** The view `transactions_list` with every column, as `direction`, which `listTotals` groups by. */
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

  /** The columns of an export file that name the account of a transaction, and whether it is ignored. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'ignored') return (row) => this.fields.ignored.exportFormat(row.ignored_at != null);
    if (!FILE_ACCOUNT_COLUMNS.includes(column as AccountColumn)) return super.formatField(column);
    return accountColumnFormatter(column as AccountColumn, this.accounts);
  }
}

/**
 * Each written field of a transaction with its value before and after.
 * @param keys - the written fields.
 * @param stored - the transaction before.
 * @param values - the written values.
 */
function changesOf(keys: string[], stored: TransactionDto, values: Partial<TransactionInsert>): StatementChanges {
  const before = stored as Record<string, unknown>;
  const after = values as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, [before[key] ?? null, after[key]]]));
}

/** The rows of the file a statement import failed, with their reasons, skipped as duplicates, and changed. */
type FileTables = {
  failed: { position: number; error: string }[];
  duplicates: number[];
  changed: number[];
};

/**
 * Adds the rows of the file one step failed, skipped, and changed to the tables of the import.
 * @param tables - the tables of the import so far.
 * @param result - the result of the step, its rows with the number in the file of each.
 * @param positionAt - the column of that number.
 */
function addFileRows(tables: FileTables, result: ImportResult, positionAt: number): void {
  const position = (cells: string[]) => Number(cells[positionAt]);
  for (const cells of result.failedRows.slice(1))
    tables.failed.push({ position: position(cells), error: cells[cells.length - 1] });
  for (const cells of result.duplicateRows.slice(1)) tables.duplicates.push(position(cells));
  for (const cells of (result.changedRows ?? []).slice(1)) tables.changed.push(position(cells));
}

/**
 * The tables of a statement import as rows of its file: the header of the file, then each row once, in file order.
 * A failed row ends with an `Error` column; a row two steps failed gives each reason once.
 * @param fileRows - the rows of the file from its header row on, header first.
 * @param tables - the rows of the file the steps failed, skipped, and changed.
 */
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

/**
 * The tables of several steps as one: the headers of the steps, each once in the order they come, then the rows of
 * every step, each cell under its header.
 * @param tables - a table per step, header first; an empty one has no rows.
 * @param trailing - columns at the end of every table that stay at the end, such as the reason of a failed row.
 */
function mergeTables(tables: string[][][], trailing = 0): string[][] {
  const filled = tables.filter((table) => table.length > 1);
  if (filled.length <= 1) return filled[0] ?? [];
  const own = (header: string[]) => header.slice(0, header.length - trailing);
  const header = [...new Set(filled.flatMap(([first]) => own(first)))];
  const tail = filled[0][0].slice(filled[0][0].length - trailing);
  return [
    [...header, ...tail],
    ...filled.flatMap(([first, ...rows]) =>
      rows.map((cells) => [
        ...header.map((name) => {
          const at = own(first).indexOf(name);
          return at < 0 ? '' : (cells[at] ?? '');
        }),
        ...cells.slice(cells.length - trailing),
      ]),
    ),
  ];
}

/**
 * An amount at two decimals, halves away from zero, as SQLite's `round(x, 2)`.
 * @param value - the amount.
 */
function roundCents(value: number): number {
  return (Math.sign(value) * Math.round(Math.abs(value) * 100)) / 100;
}
