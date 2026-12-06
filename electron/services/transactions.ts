import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  AccountType,
  FilterOptions,
  Origin,
  RateMatch,
  ReadRepository,
  Relation,
  Repository,
  SortSpec,
  transactions,
} from '@db';
import {
  ConvertedService,
  CurrencyCodeField,
  DateField,
  Field,
  SignedNumberField,
  StringField,
  earliestRecordDate,
  errorNotFound,
  errorUnrecognized,
  errorUnsupportedCurrency,
  guessDateFormat,
  inTransaction,
  readDate,
  readNumber,
  readTime,
  readTimeAfterDate,
  DEFAULT_DATE_FORMAT,
  DEFAULT_NUMBER_FORMAT,
} from './core';
import type {
  AmountRangeFilter,
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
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
  Transact,
  WriteCounts,
} from './core';
import type { AccountChoice, AccountDto, AccountService } from './accounts';
import {
  ACCOUNT_ID_CELL,
  AccountIdCellField,
  accountColumnFormatter,
  accountCurrencyIssue,
  accountOfCell,
  accountSearch,
  accountTypeAndInstitution,
  noAccountCell,
  sortByAccount,
  withAccountColumns,
  withAccountIdCells,
  withoutAddedColumns,
} from './record-accounts';
import type { AccountColumn, RecordAccountColumns } from './record-accounts';
import type { InstitutionService } from './institutions';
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

/** Header of the column a statement import adds when no column holds the time: the time of the date cell. */
const TIME_CELL = '\u0000time';

export const errorCurrencyRequired = 'Currency is required';
export const errorAccountNumberDigits = 'Account number needs four digits';
export const errorAccountOrNumber = 'An account or an account number column is required';
export const errorSeveralAccounts = (lastFour: string) => `Several accounts end with ${lastFour}`;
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

/** An amount with the currency the cell may write after it: `3762,00 USD`. */
type AmountCell = { amount: number; currency?: string };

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
    date: new DateField('date', now).notBefore(earliestRecordDate).noFuture(),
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
  }) as const satisfies FieldsOf<TransactionDto>;

/** The fields and the `amount_range` list filter, which is not a field: it is only typed here, so the filter DTO names it. */
type Fields = ReturnType<typeof fields> & { amount_range: AmountRangeFilter };

/** The columns of a transaction a file holds, besides those of its account. */
const VALUE_COLUMNS = Object.keys(fields(() => new Date(), [])).filter((key) => key !== 'account_id');

/** Columns `export` accepts, in file order: every stored column, the account as Balances writes it. */
const EXPORT_COLUMNS = [
  'date',
  'time',
  'institution',
  'account_type',
  'account',
  'last_four',
  ...VALUE_COLUMNS.filter((key) => key !== 'date' && key !== 'time'),
  'amount',
  'currency',
];

/** The columns of an export or own import file that name the account. */
const FILE_ACCOUNT_COLUMNS: readonly AccountColumn[] = ['institution', 'account_type', 'account', 'last_four'];

/** Filters of transactions besides those of their fields. */
export type TransactionFilters = {
  institution_id?: number[];
  account_type?: AccountType[];
  /** By the sign of the amount: `in` is 0 or more, `out` below 0. */
  flow?: ('in' | 'out')[];
  /** The transactions these statement imports wrote. */
  statement_import_id?: number[];
  /** Read only with `statement_import_id`: only the transactions written that way. */
  operation?: StatementOperation[];
};

/**
 * What `list` answers as its summary, in the chosen currency: money in, and money out as a positive amount, each
 * counting its own transactions.
 */
export type TransactionSummary = { in: ListSummary; out: ListSummary };

/** A listed transaction in a chosen currency: one that is not converted has no rate. */
export type TransactionListRow = TransactionDto &
  Omit<ConvertedColumns, 'rate_match'> & { rate_match: RateMatch | null } & RecordAccountColumns;

type TransactionList = ConvertedService<TransactionDto, TransactionInsert, Fields, never, TransactionSummary>['list'];
/** What `TransactionService.list` takes: filters, sort, pagination, and the currency to convert into. */
export type TransactionListOptions = NonNullable<Parameters<TransactionList>[0]> & TransactionFilters;
export type TransactionListResult = ReturnType<TransactionList> & { items: RecordAccountColumns[] };

export type StatementImportOptions = ImportOptions & {
  institution_id: number;
  /** The one account of the file; without it the rows name their account in `account_number`. */
  account_id?: number;
  file_name: string;
  /** The period the statement was made for; a side left out is the earliest or the latest date of the rows. */
  period?: { from?: string; to?: string };
  /** What to do with account numbers no account has. Default `report`. */
  unknownAccounts?: 'report' | 'create';
};

export type StatementImportResult = ImportResult & {
  /** Stored operations whose values other than the status the file changed. */
  changed: number;
  /** The file's header, then each such row; empty when none. */
  changedRows: string[][];
  accountsCreated: number;
  /** The statement import the file was stored as; null when no row of the file was read. */
  statement_import_id: number | null;
  /** Set when nothing was stored because numbers match no account: the file column and its distinct values in file order. */
  unknownAccounts?: { column: string; values: string[] };
};

/** One import that wrote a transaction, with each field it wrote before and after; none for `created`. */
export type TransactionHistoryEntry = Omit<StatementHistoryEntry, 'changes'> & {
  changes: { field: TransactionField; before: unknown; after: unknown }[];
};

/** The dates `statementDates` reads from a file. */
export type StatementDates = { dateFormat: string; from: string; to: string };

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
  /** Rows without a `bank_transaction_id` are the same when these are; the time is compared in `sameRecord`. */
  protected duplicateKey = ['account_id', 'date', 'original_amount', 'original_currency', 'bank_description'] as const;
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
  protected defaultSort: SortSpec<TransactionDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'time', order: 'desc', nulls: 'last' },
    { column: 'id', order: 'desc' },
  ];
  protected optionColumns: readonly TransactionField[] = ['bank_status'];

  /** Transactions are never edited, so no field is changed by a batch update. */
  protected get batchFields(): string[] {
    return [];
  }

  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  /** The rows the running write was given: the rows of the file that were read. */
  private readRows: TransactionInsert[] = [];
  /** What the running write did to each transaction it created, updated, or changed, with its account. */
  private writtenRows: (StatementWrite & { account_id: number })[] = [];

  constructor(
    repository: Repository<TransactionDto, TransactionInsert>,
    readRepository: ReadRepository<TransactionListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly accounts: AccountService,
    private readonly institutions: InstitutionService,
    private readonly statements: StatementService,
    rates: RateService,
    private readonly currencies: CurrencyService,
    private readonly transact: Transact,
    now?: () => Date,
  ) {
    // The core service reads the table's and the converted columns of the view, so the view is narrowed here.
    super(
      repository,
      readRepository as unknown as ReadRepository<TransactionDto & ConvertedColumns>,
      convertedRepository,
      rates,
      currencies,
      now,
    );
    this.fields = fields(this.now, [...this.catalogCodes()]) as Fields;
  }

  /** The codes of the catalog. */
  private catalogCodes(): Set<string> {
    return new Set(this.currencies.list({ size: ALL }).items.map((currency) => currency.code));
  }

  /** What the rows of the running import are checked against, read once per import; none outside one. */
  private importLookups: { catalog: Set<string>; accounts: Map<number, AccountChoice> } | null = null;

  /** What a row is checked against: that of the running import, or read now. */
  private lookups() {
    return (
      this.importLookups ?? {
        catalog: this.catalogCodes(),
        accounts: new Map(this.accounts.choices().map((account) => [account.id, account])),
      }
    );
  }

  /**
   * What callers may send: an own file names the account by its institution, type, name, and last four digits; a
   * statement file by `account_number` when no account is given.
   */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    const others = (fields: string[]) => fields.filter((field) => field !== 'account_id');
    return {
      ...description,
      importFields: {
        required: others(required),
        optional: [...FILE_ACCOUNT_COLUMNS, 'account_number', ...others(optional)],
      },
    };
  }

  /**
   * Imports the file of an institution: every row is a transaction of the given account, or of the account of the
   * institution whose last four digits end its `account_number`. Statements of the read period are added. The
   * whole import is one database transaction.
   * @param data - rows where the first row is the header and the rest are data rows.
   * @param options - the institution, the account, the file name, the period, the column mapping, and the formats.
   * @returns the counts of the import, or the issue that rejected it.
   */
  importStatement(data: string[][], options: StatementImportOptions): Result<StatementImportResult> {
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
    const periodIssue = this.periodIssue(options.period);
    if (periodIssue) return { ok: false, issues: [periodIssue] };
    const [header = [], ...rows] = data;
    const columns = options.columns as Record<string, string> | undefined;
    // With a mapping, a column it leaves out is not read.
    const keys = header.map((h) => (columns ? (columns[h] ?? '') : h));
    const numberAt = keys.indexOf('account_number');
    if (options.account_id === undefined && numberAt < 0)
      return { ok: false, issues: [{ field: 'account_id', message: errorAccountOrNumber }] };

    // The account of each row: the given one, or the one its number ends with.
    const unknown = new Map<string, string[]>();
    const accountCell = (row: string[]): string => {
      if (options.account_id !== undefined) return String(options.account_id);
      const cell = numberAt >= 0 ? (row[numberAt] ?? '').trim() : '';
      const digits = cell.replace(/\D/g, '');
      if (digits.length < 4) return noAccountCell(errorAccountNumberDigits);
      const lastFour = digits.slice(-4);
      const matching = ofInstitution.filter((account) => account.last_four === lastFour);
      if (matching.length > 1) return noAccountCell(errorSeveralAccounts(lastFour));
      if (matching.length === 1) return String(matching[0].id);
      unknown.set(lastFour, [...(unknown.get(lastFour) ?? []), cell]);
      return '';
    };
    rows.forEach(accountCell);
    const today = this.today();
    const dateAt = keys.indexOf('date');
    const dateFormat =
      options.dateFormat ??
      guessDateFormat(
        rows.map((row) => (dateAt >= 0 ? (row[dateAt] ?? '') : '')),
        today,
      );
    if (unknown.size > 0 && options.unknownAccounts !== 'create') {
      const values = [...new Set(rows.map((row) => (row[numberAt] ?? '').trim()))].filter((value) =>
        [...unknown.values()].some((cells) => cells.includes(value)),
      );
      return {
        ok: true,
        data: {
          ...emptyResult(dateFormat, options.numberFormat ?? DEFAULT_NUMBER_FORMAT),
          unknownAccounts: { column: header[numberAt], values },
        },
      };
    }

    // A time from its own column, or else from the date cell.
    const timeFromDate = !keys.includes('time') && dateAt >= 0;
    const readCells = (row: string[]) => {
      const cells = header.map((_, i) => row[i] ?? '');
      const time = timeFromDate ? [readTimeAfterDate(row[dateAt] ?? '') ?? ''] : [];
      return [...cells, accountCell(row), ...time];
    };
    const mapping = Object.fromEntries(header.map((h, i) => [h, keys[i] === 'account_number' ? '' : keys[i]]));
    const added = [ACCOUNT_ID_CELL, ...(timeFromDate ? [TIME_CELL] : [])];
    const addedColumns = { [ACCOUNT_ID_CELL]: 'account_id', ...(timeFromDate ? { [TIME_CELL]: 'time' } : {}) };

    return inTransaction(this.transact, () => {
      const createdIds: number[] = [];
      for (const [lastFour, cells] of unknown) {
        const currencies = [
          ...new Set(
            rows
              .filter((row) => cells.includes((row[numberAt] ?? '').trim()))
              .map((row) => (row[keys.indexOf('original_currency')] ?? '').trim().toUpperCase()),
          ),
        ];
        const currency = currencies.length === 1 && this.catalogCodes().has(currencies[0]) ? currencies[0] : undefined;
        const created = this.accounts.createImported({
          institution_id: institution.id,
          name: 'Imported',
          last_four: lastFour,
          type: 'account',
          status: 'active',
          ...(currency ? { currency } : {}),
        });
        if (!created.ok) return created;
        ofInstitution.push({ ...created.data } as AccountChoice);
        createdIds.push(created.data.id);
      }
      unknown.clear();
      let result: ReturnType<TransactionService['importRows']>;
      let read: TransactionInsert[];
      let written: (StatementWrite & { account_id: number })[];
      try {
        result = this.importRows([[...header, ...added], ...rows.map(readCells)], {
          ...options,
          dateFormat,
          columns: { ...mapping, ...addedColumns },
          onDuplicate: 'skip',
          origin: 'imported',
        });
      } finally {
        // Read and cleared also when the import throws, so the next one never starts with these rows.
        read = this.readRows;
        written = this.writtenRows;
        this.readRows = [];
        this.writtenRows = [];
      }
      // An account is kept only for a number with a row stored on it; one whose rows all failed is taken back.
      const used = new Set(read.map((row) => row.account_id));
      for (const id of createdIds.filter((created) => !used.has(created))) {
        const removed = this.accounts.delete(id);
        if (!removed.ok) return removed;
      }
      const accountsCreated = createdIds.filter((id) => used.has(id)).length;
      const dates = read.map((row) => row.date).sort();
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
              statements: [...new Set(read.map((row) => row.account_id))].map((accountId) => ({
                account_id: accountId,
                period,
                writes: written
                  .filter((write) => write.account_id === accountId)
                  .map(({ transaction_id, operation, changes }) => ({ transaction_id, operation, changes })),
              })),
            })
          : null;
      const tables = withoutAddedColumns(result, header.length, added.length);
      return {
        ok: true,
        data: {
          ...tables,
          changed: result.changed ?? 0,
          changedRows: tables.changedRows ?? [],
          accountsCreated,
          statement_import_id: statementImportId,
        },
      };
    });
  }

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
   * The date format a statement import reads the file with and the earliest and the latest date of its rows.
   * Writes nothing.
   * @param data - rows where the first row is the header and the rest are data rows.
   * @param options - the column mapping and the date format; a format left out is guessed as the import guesses it.
   * @returns the format and the dates; `null` when no row has a date that reads.
   */
  statementDates(data: string[][], options: ImportOptions = {}): StatementDates | null {
    const [header = [], ...rows] = data;
    const columns = options.columns as Record<string, string> | undefined;
    const at = header.findIndex((h) => (columns ? columns[h] : h) === 'date');
    if (at < 0) return null;
    const cells = rows.map((row) => (row[at] ?? '').trim());
    const dateFormat = options.dateFormat ?? guessDateFormat(cells, this.today());
    const dates = cells
      .map((cell) => (cell ? readDate(cell, dateFormat) : undefined))
      .filter((date): date is string => date !== undefined)
      .sort();
    return dates.length === 0 ? null : { dateFormat, from: dates[0], to: dates[dates.length - 1] };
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
   * the catalog on any other. An amount and its currency are set together.
   */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = [...super.rowIssues(row)];
    const { accounts } = this.lookups();
    const account = accountOfCell(row.account_id, (id) => accounts.get(id) ?? null);
    if (!account.ok) return [...issues, ...account.issues];
    issues.push(...this.currencyIssues(account.data, row.original_currency as string | undefined));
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

  /** A row takes the currency of its account, and the currency an amount cell writes after the amount. */
  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    return rows.map((row) => {
      const out: Record<string, unknown> = { ...row, account_id: Number(row.account_id) };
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
      else changed.push(row);
      operations.set(row, {
        transaction_id: stored.id,
        operation: fills ? 'updated' : 'changed',
        changes: changesOf(differs, stored, values),
      });
    }
    const inserted = fresh.length > 0 ? this.repository.insert(fresh).inserted : [];
    fresh.forEach((row, index) => writtenAs.set(row, inserted[index]));
    void onDuplicate;
    // A row without an id is the stored transaction it copies; one that only adds values that transaction lacks
    // fills them, one with any other value is a duplicate. Rows of one file are never copies of each other: no such
    // row pairs with a transaction another row of the file created or updated.
    const writtenByFile = new Set([...writtenAs.values()].map((dto) => dto.id));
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
    const plainInserted = plainFresh.length > 0 ? this.repository.insert(plainFresh).inserted : [];
    plainFresh.forEach((row, index) => writtenAs.set(row, plainInserted[index]));
    this.writtenRows = rows.flatMap((row) => {
      const dto = writtenAs.get(row);
      if (!dto) return [];
      const write = operations.get(row) ?? { transaction_id: dto.id, operation: 'created' as const, changes: null };
      return [{ ...write, account_id: dto.account_id }];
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

  /** The time of two rows is compared only when both have one. */
  protected override sameRecord(imported: TransactionInsert, stored: TransactionDto): boolean {
    return imported.time == null || stored.time == null || imported.time === stored.time;
  }

  /**
   * The imports that wrote a transaction, newest first, each with the fields it wrote before and after.
   * @param id - the transaction.
   */
  history(id: number): TransactionHistoryEntry[] {
    return this.statements.historyOf(id) as TransactionHistoryEntry[];
  }

  /**
   * Writes values of transactions back as the undo of an import does: as a change by an import, so their
   * converted amounts are worked out again.
   * @param values - the values of each transaction by its id.
   */
  revert(values: Map<number, Partial<TransactionInsert>>): void {
    const written: TransactionDto[] = [];
    for (const [id, patch] of values) written.push(...this.repository.update([id], patch).updated);
    if (written.length > 0) this.afterWrite(written);
  }

  /**
   * The statement imports that wrote a transaction, with their number.
   * @param id - the transaction.
   */
  override relations(id: number): Relation[] {
    const count = new Set(this.statements.historyOf(id).map((entry) => entry.statement_import_id)).size;
    return [...super.relations(id), ...(count > 0 ? [{ table: 'statement_imports', count, currencies: [] }] : [])];
  }

  /** Lists transactions; each row also has its account and the institution of that account. */
  override list(options: TransactionListOptions = {}): TransactionListResult {
    const result = super.list(options);
    return { ...result, items: withAccountColumns(result.items, this.accounts) };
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
    const {
      flow,
      institution_id: institutionIds,
      account_type: types,
      statement_import_id: importIds,
      operation: operations,
      ...own
    } = filter ?? {};
    const options = accountTypeAndInstitution(super.toRepoFilter(own as FilterDtoOf<Fields>), this.accounts, {
      institutionIds,
      types,
    });
    if (importIds?.length) {
      const ids = this.statements.transactionIdsOf(importIds, operations);
      options.oneOf = [...(options.oneOf ?? []), { column: 'id', values: ids.length > 0 ? ids : NO_IDS }];
    }
    const directions = new Set(flow ?? []);
    const ranges = [...(options.ranges ?? [])];
    if (directions.size === 1)
      ranges.push({ column: 'original_amount', ...(directions.has('in') ? { gte: 0 } : { lt: 0 }) });
    return accountSearch({ ...options, ranges: ranges.length > 0 ? ranges : undefined }, this.accounts);
  }

  /** Sorting by account orders transactions by institution name, then account name, then last four digits. */
  protected override toRepoSort(sortBy?: keyof TransactionDto, sortOrder?: 'asc' | 'desc'): SortSpec<TransactionDto>[] {
    return sortByAccount(super.toRepoSort(sortBy, sortOrder), this.accounts);
  }

  /** Money in and money out of the matching transactions in the chosen currency. */
  protected override summary(filter: FilterOptions<TransactionDto & ConvertedColumns>): TransactionSummary {
    const currency = String(filter.filter?.currency);
    const part = (range: { gte: number } | { lt: number }, sign: number): ListSummary & { count: number } => {
      const ranges = [...(filter.ranges ?? []), { column: 'original_amount' as const, ...range }];
      const totals = this.readRepository.totals({ ...filter, ranges, column: 'amount' });
      // `|| 0`: money out of no transaction is 0, not -0.
      return {
        totalAmount: sign * totals.sum || 0,
        currency,
        unconverted: totals.count - totals.filled,
        count: totals.count,
      };
    };
    return { in: part({ gte: 0 }, 1), out: part({ lt: 0 }, -1) };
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

  /** The columns of an export file that name the account of a transaction. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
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

/** The result of an import that stored nothing. */
function emptyResult(dateFormat: string, numberFormat: Formats['numberFormat']): StatementImportResult {
  return {
    imported: 0,
    updated: 0,
    duplicates: 0,
    duplicateRows: [],
    failed: 0,
    failedRows: [],
    dateFormat,
    numberFormat,
    created: {},
    changed: 0,
    changedRows: [],
    accountsCreated: 0,
    statement_import_id: null,
  };
}
