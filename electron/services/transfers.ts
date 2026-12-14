import { transferDirections, transferTypes } from '@db';
import type {
  ColumnConditions,
  FilterOptions,
  ListResult,
  Origin,
  ReadRepository,
  SortSpec,
  TransferDirection,
  transfersView,
} from '@db';
import {
  CurrencyCodeField,
  DateField,
  earliestRecordDate,
  EnumField,
  errorNotFound,
  errorRequired,
  ImportService,
  inTransaction,
  errorFollows,
  errorTransactionKept,
  LOCKED_FIELDS,
  PositiveNumberField,
  StringField,
  transactionIdField,
  withoutFutureCheck,
} from './core';
import type {
  AmountRange,
  CreateInputOf,
  DuplicatePolicy,
  FilterDtoOf,
  ImportOptions,
  ImportResult,
  Issue,
  LabelsOf,
  ListOptions,
  ListSummary,
  Result,
  ServiceDescription,
  TableSelection,
  Transact,
  WriteCounts,
} from './core';
import { accountIdField } from './accounts';
import type { AccountChoice, AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import { SIDE_COLUMNS } from './transfer-sides';
import type { TransferInsert, TransferRow, TransferSideService, TransferStore } from './transfer-sides';

const fields = (currencyCodes: readonly string[], accounts: AccountService, now: () => Date) =>
  ({
    type: new EnumField('type', transferTypes).default('transfer'),
    from_account_id: accountIdField('from_account_id', accounts).nullable(),
    sent_date: new DateField('sent_date', now).notBefore(earliestRecordDate).noFuture().nullable(),
    sent_amount: new PositiveNumberField('sent_amount').nullable(),
    sent_currency: new CurrencyCodeField('sent_currency', currencyCodes).nullable(),
    sent_description: new StringField('sent_description', 500).nullable(),
    sent_transaction_id: transactionIdField(),
    to_account_id: accountIdField('to_account_id', accounts).nullable(),
    received_date: new DateField('received_date', now).notBefore(earliestRecordDate).noFuture().nullable(),
    received_amount: new PositiveNumberField('received_amount').nullable(),
    received_currency: new CurrencyCodeField('received_currency', currencyCodes).nullable(),
    received_description: new StringField('received_description', 500).nullable(),
    received_transaction_id: transactionIdField(),
  }) as const;

type Fields = ReturnType<typeof fields>;

/** Why a transfer without a side is rejected. */
export const errorTransferSide = 'A transfer needs at least one side';
const SAME_ACCOUNT = 'From and to accounts are the same';
const RECEIVED_EARLY = 'Received date cannot be more than 1 day before the sent date';
const RECEIVED_MORE = 'Received amount cannot be greater than the sent amount';
const TRANSFER_TWO_CURRENCIES = 'A transfer between two currencies is an FX';
const FX_ONE_CURRENCY = 'An FX transfer needs two currencies';
const ATM_NO_BANK = 'An ATM transfer needs a bank account on one side';
const ATM_TWO_BANKS = 'An ATM transfer cannot have two bank accounts';
const OTHER_SIDE = 'A transfer is merged with a transfer of the other side';
const BOTH_SIDES = 'Transfer has both sides';
const ONE_SIDE = 'Transfer has one side';

/** How many days after an outgoing transfer its incoming side is looked for. */
const CANDIDATE_DAYS = 10;
/** How far, as a part of the amount of a transfer, the amount of its other side is looked for. */
const CANDIDATE_TOLERANCE = 0.1;
const DAY = 24 * 60 * 60 * 1000;

/** The `YYYY-MM-DD` date a number of days after a date; before it for a negative number. */
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/** Days from one `YYYY-MM-DD` date to another; negative when the second is earlier. */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** An amount rounded to two decimals. */
const round2 = (amount: number) => Math.round(amount * 100) / 100;

/** The name of each side in the columns of a file and of a listed row: `from_account`, `to_account_number`. */
const SIDE_NAMES = { outgoing: 'from', incoming: 'to' } as const;
type SideName = (typeof SIDE_NAMES)[TransferDirection];

/** The fields of each side that every side has; its description is the only optional one. */
const REQUIRED = ['account_id', 'date', 'original_amount', 'original_currency'] as const;
const VALUES = [...REQUIRED, 'description'] as const;

/** Columns of an import or export file that name the account of a side, after `from_` or `to_`. */
const ACCOUNT_PARTS = {
  institution: (account: AccountChoice) => account.institution_name,
  account: (account: AccountChoice) => account.name,
  account_number: (account: AccountChoice) => account.account_number ?? account.iban ?? '',
} as const;
type AccountPart = keyof typeof ACCOUNT_PARTS;
const PARTS = Object.keys(ACCOUNT_PARTS) as AccountPart[];

/** The columns of a file for one side: the parts of its account, then its values. */
const fileColumns = (direction: TransferDirection) => {
  const columns = SIDE_COLUMNS[direction];
  return [
    ...PARTS.map((part) => `${SIDE_NAMES[direction]}_${part}`),
    columns.date,
    columns.original_amount,
    columns.original_currency,
    columns.description,
  ];
};

/**
 * The columns of an import file that belong to no side: a row of a bank statement has one date, one amount, and
 * one account, and its direction says which side of the transfer they are. By the value of a side they stand for.
 */
const NEUTRAL = {
  date: 'date',
  original_amount: 'amount',
  original_currency: 'amount_currency',
  description: 'description',
} as const;

/** The columns of each side as an exported file has them, in file order. */
const SIDE_FILE_COLUMNS = transferDirections.flatMap(fileColumns);
/** Columns an import reads, in file order: the type and the direction, the columns of no side, then those of each side. */
const IMPORT_COLUMNS = ['type', 'direction', ...Object.values(NEUTRAL), ...PARTS, ...SIDE_FILE_COLUMNS];
/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = ['type', ...SIDE_FILE_COLUMNS, 'sent_converted', 'received_converted', 'currency'];

/** The minus an amount cell starts with ("-" or U+2212), with the spaces around it. */
const MINUS = /^\s*[-\u2212]\s*/;

/** Whether an amount cell is of money that left: it starts with a minus, or has no digit but 0. */
const leaves = (cell: string) => MINUS.test(cell) || !/[1-9]/.test(cell);

/** Why a row whose direction is neither of the two is rejected. */
const errorDirection = (value: string) =>
  `Invalid direction: ${value}. Expected format: ${transferDirections.join(' | ')}`;

/** Header of the column an import adds to its file for a side: the label of its account, or why it has none. */
const sideCell = (side: SideName) => `\u0000${side}`;

/** Starts the added cell of a side whose account was not found; the reason follows. */
const NO_ACCOUNT = '\u0000no-account:';

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** An id list no row matches. */
const NO_IDS = [-1];

export type TransferDto = TransferRow;
export type { TransferInsert };
export type TransferField = keyof TransferDto;
/** A column `export` writes: a value of a side, a part of the account of a side, or a converted amount. */
export type TransferExportColumn =
  TransferField | `${SideName}_${AccountPart}` | 'sent_converted' | 'received_converted' | 'currency';
/** The converted amounts of a listed transfer, and how the rate of each was found. */
type ConvertedSides = Pick<
  (typeof transfersView)['$inferSelect'],
  'currency' | 'sent_converted' | 'sent_rate_match' | 'received_converted' | 'received_rate_match'
>;
type ConvertedTransfer = TransferRow & ConvertedSides;
/** The accounts of a listed transfer, each as the Accounts page names it; none for a side that does not exist. */
export type TransferSides = { from: AccountChoice | null; to: AccountChoice | null };
/** A listed transfer: its accounts, also as text, and, in a default currency, its converted amounts. */
export type TransferListRow = TransferDto & Partial<ConvertedSides> & LabelsOf<Fields> & TransferSides;
/**
 * A transfer another one can be merged with. `approx_amount` is its amount in the currency of that other transfer,
 * by the stored rate of its own date; null in the same currency, and when no rate is stored.
 */
export type TransferCandidate = TransferListRow & { approx_amount: number | null };

/**
 * Filters of transfers that look at both sides: a date range either date is in, an account or a currency of either
 * side, whether the transfer has both sides, and whether it has a given side.
 */
export type TransferSideFilter = {
  date_from?: string;
  date_to?: string;
  account_id?: number[];
  /** The institutions, as on Balances: a transfer matches by the account of either side. */
  institution_id?: number[];
  currencies?: string[];
  /** The transfers whose sent amount or received amount is between the bounds. */
  amount_range?: AmountRange;
  sides?: 'both' | 'one';
  /** Only the transfers that have this side. */
  has?: TransferDirection;
  /** Linked to a transaction: the transfers with a side made of a transaction, or the others. */
  transaction?: boolean;
  /** The transfers with a side made of one of these transactions. */
  transaction_id?: number[];
};
/** One total: the sum of the converted amounts of the sides it counts, and how many it counts. */
export type TransferTotal = ListSummary & { count: number };
export type TransferSummary = { sent: TransferTotal; received: TransferTotal };
/** What a bulk update did: the transfers changed, and those kept as they were because a rule rejected the change. */
export type TransferBatchResult = { updated: number; rejected: number; locked?: number };

type TransferFilter = FilterDtoOf<Fields> & TransferSideFilter;
/** What `TransferService.list` takes: filters, sort, pagination, and the currency to convert into. */
export type TransferListOptions = ListOptions<TransferFilter, ConvertedTransfer> & { currency?: string };
/** The answer of `list`: every row has the account of each of its sides. */
export type TransferListResult = ListResult<TransferListRow> & { summary?: TransferSummary };

/** What follows the fees of transfers when two become one and one becomes two; `FeeService` is the one. */
export interface TransferFeesSource {
  /** Two transfers became one: the fees of the dropped one go to the kept one. Called before the drop. */
  merged(keptId: number, droppedId: number): void;
  /** One transfer became two: its fees, all still on `from`, are divided between the two. */
  split(from: TransferDto, to: TransferDto): void;
}

/** One move of money: what was sent from an account and what was received on an account, as its two sides. */
export class TransferService extends ImportService<TransferDto, TransferInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: TransferField[] = [
    'sent_date',
    'received_date',
    'sent_amount',
    'received_amount',
    'sent_description',
    'received_description',
  ];
  protected get batchFields(): string[] {
    return ['type', 'from_account_id', 'to_account_id'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<TransferDto>[];

  /** The accounts the rows of the running import name, by the cell `importRows` added. */
  private importAccounts = new Map<string, number>();

  /** The accounts by id while an import or a bulk update checks its rows, so they are read once for all of them. */
  private accountsById: Map<number, AccountChoice> | null = null;

  /** Runs a check of many rows with the accounts read once. */
  private withAccounts<T>(run: () => T): T {
    this.accountsById = new Map(this.accounts.choices().map((account) => [account.id, account]));
    try {
      return run();
    } finally {
      this.accountsById = null;
    }
  }

  constructor(
    private readonly store: TransferStore,
    private readonly converted: ReadRepository<ConvertedTransfer>,
    private readonly sides: TransferSideService,
    private readonly accounts: AccountService,
    private readonly currencies: CurrencyService,
    private readonly rates: Pick<RateService, 'storedRate'>,
    private readonly transact: Transact,
    now?: () => Date,
  ) {
    super(store, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      this.now,
    );
  }

  /**
   * What callers may send: an import file names the account of each side by its institution, type, name, and last
   * four digits, or gives one side by the columns of no side and a direction; no column is required.
   */
  override describe(): ServiceDescription {
    return { ...super.describe(), importFields: { required: [], optional: [...IMPORT_COLUMNS] } };
  }

  /**
   * A transfer has a side; a side has its account, date, amount, and currency, in the currency of an account that
   * has one. With both sides the money arrives no earlier than it left and moves between two accounts or two
   * currencies; a transfer is then in one currency, an FX in two, and an ATM transfer has one account of Cash. An import row whose account was not found fails with
   * the reason of each such side.
   * @param row - parsed row values; an account is an id, or in an import the cell `importRows` added.
   */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const accounts = this.accountsById ?? new Map(this.accounts.choices().map((account) => [account.id, account]));
    const sides = transferDirections.map((direction) => {
      const columns = SIDE_COLUMNS[direction];
      const cell = row[columns.account_id];
      const notFound = typeof cell === 'string' && cell.startsWith(NO_ACCOUNT) ? cell.slice(NO_ACCOUNT.length) : null;
      const id = typeof cell === 'string' ? this.importAccounts.get(cell) : (cell as number | null | undefined);
      return {
        columns,
        notFound,
        account: id == null ? undefined : accounts.get(id),
        exists: VALUES.some((key) => row[columns[key]] != null),
        date: row[columns.date] as string | null | undefined,
        amount: row[columns.original_amount] as number | null | undefined,
        currency: row[columns.original_currency] as string | null | undefined,
      };
    });
    const notFound = sides.flatMap((side) =>
      side.notFound === null ? [] : [{ field: side.columns.account_id, message: side.notFound }],
    );
    if (notFound.length > 0) return notFound;
    if (!sides.some((side) => side.exists)) return [{ message: errorTransferSide }];
    const issues: Issue[] = [];
    for (const side of sides.filter((s) => s.exists)) {
      for (const key of REQUIRED) {
        const field = side.columns[key];
        if (row[field] == null) issues.push({ field, message: errorRequired(field.replace(/_id$/, '')) });
      }
      const currency = side.account?.currency;
      if (currency && side.currency && currency !== side.currency)
        issues.push({ field: side.columns.original_currency, message: `${currency} Account is selected` });
    }
    const [out, incoming] = sides;
    if (issues.length > 0 || !out.exists || !incoming.exists) return issues;
    // The date of a side with a time and of one without can be a day apart: money may arrive a day before it left.
    if ((incoming.date as string) < addDays(out.date as string, -1))
      issues.push({ field: 'received_date', message: RECEIVED_EARLY });
    // What a rate turns the sent amount into is not known; in one currency nothing is added on the way.
    if (out.currency === incoming.currency && (incoming.amount as number) > (out.amount as number))
      issues.push({ field: 'received_amount', message: RECEIVED_MORE });
    if (out.account && out.account.id === incoming.account?.id && out.currency === incoming.currency)
      issues.push({ field: 'to_account_id', message: SAME_ACCOUNT });
    // A type that was not given is worked out from the currencies when the transfer is written.
    if (row.type === 'transfer' && out.currency !== incoming.currency)
      issues.push({ message: TRANSFER_TWO_CURRENCIES });
    if (row.type === 'fx' && out.currency === incoming.currency) issues.push({ message: FX_ONE_CURRENCY });
    if (row.type === 'atm' && out.account && incoming.account) {
      const cash = [out, incoming].filter((side) => side.account?.institution_kind === 'cash').length;
      if (cash === 2) issues.push({ message: ATM_NO_BANK });
      if (cash === 0) issues.push({ message: ATM_TWO_BANKS });
    }
    return issues;
  }

  /**
   * An import file gives each side by its own columns, as an exported file does, or one side by the columns of no
   * side, as a bank statement does: its amount, currency, description, and account are then of the side its
   * direction names, the amount without its sign; a row without a direction is outgoing when its amount is negative
   * or zero, incoming otherwise. A side of the row without a date of its own takes the date of no side, else the
   * date of the other side, and without a description of its own the description of no side. A side gets the stored account its four cells name; a side with four blank cells
   * names none; a side that names no account, or several, fails the row. Nothing is added.
   */
  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    // With a mapping, a column it leaves out is not read.
    const keys = header.map((h) => (columns ? (columns[h] ?? '') : h));
    const labels = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    const names = Object.values(SIDE_NAMES);
    const values = ['date', 'original_amount', 'original_currency', 'description'] as const;
    this.importAccounts = new Map();
    // A statement names one account on every row: each account a file names is looked up once.
    const lookups = new Map<string, string>();
    const cell = (row: string[], key: string) => {
      const index = keys.indexOf(key);
      return index < 0 ? '' : (row[index] ?? '').trim();
    };
    /** The cells an import adds to a row: the account of each side, then the values of each side. */
    const added = (row: string[]): string[] => {
      const given = cell(row, 'direction').toLowerCase();
      // A date or a description alone names no side: it is of every side the row has.
      const own = [NEUTRAL.original_amount, NEUTRAL.original_currency, ...PARTS].some((key) => cell(row, key) !== '');
      // The side the columns of no side are of; none for a row that has only the columns of its sides.
      let side: TransferDirection | null = null;
      if (own && given === '') side = leaves(cell(row, NEUTRAL.original_amount)) ? 'outgoing' : 'incoming';
      else if (own && transferDirections.includes(given as TransferDirection)) side = given as TransferDirection;
      else if (own)
        return [NO_ACCOUNT + errorDirection(cell(row, 'direction')), '', ...names.flatMap(() => values.map(() => ''))];
      const of = (direction: TransferDirection, key: string, neutral: string) =>
        cell(row, key) || (side === direction ? neutral : '');
      const accountOf = (direction: TransferDirection) => {
        const name = SIDE_NAMES[direction];
        const [institution, account, number] = PARTS.map((part) => of(direction, `${name}_${part}`, cell(row, part)));
        if ([institution, account, number].every((text) => text === '')) return '';
        const key = JSON.stringify([name, institution, account, number]);
        const known = lookups.get(key);
        if (known !== undefined) return known;
        const found = this.accounts.lookup({ institution, name: account, number }, `${name} account`);
        const label = found.ok ? (labels.get(found.data.id) as string) : NO_ACCOUNT + found.issues[0].message;
        if (found.ok) this.importAccounts.set(label, found.data.id);
        lookups.set(key, label);
        return label;
      };
      /** Whether the row has a side: by the columns of no side, or by a cell of its own. */
      const has = (direction: TransferDirection) =>
        side === direction ||
        [...PARTS.map((part) => `${SIDE_NAMES[direction]}_${part}`), ...Object.values(SIDE_COLUMNS[direction])].some(
          (key) => cell(row, key) !== '',
        );
      /** The date of a side the row has: its own, else the date of no side, else the date of the other side. */
      const dateOf = (direction: TransferDirection) => {
        const other = direction === 'outgoing' ? 'incoming' : 'outgoing';
        const date = cell(row, SIDE_COLUMNS[direction].date);
        if (date !== '' || !has(direction)) return date;
        return cell(row, NEUTRAL.date) || cell(row, SIDE_COLUMNS[other].date);
      };
      const valueOf = (direction: TransferDirection, key: (typeof values)[number]) => {
        if (key === 'date') return dateOf(direction);
        const neutral = cell(row, NEUTRAL[key]);
        if (key === 'description')
          return cell(row, SIDE_COLUMNS[direction].description) || (has(direction) ? neutral : '');
        // The direction says where the money went, so the sign of the amount says nothing more.
        return of(
          direction,
          SIDE_COLUMNS[direction][key],
          key === 'original_amount' ? neutral.replace(MINUS, '') : neutral,
        );
      };
      return [
        ...transferDirections.map(accountOf),
        ...transferDirections.flatMap((direction) => values.map((key) => valueOf(direction, key))),
      ];
    };
    const addedHeader = [
      ...names.map(sideCell),
      ...transferDirections.flatMap((direction) => values.map((key) => `\u0000${SIDE_COLUMNS[direction][key]}`)),
    ];
    const withAdded = [
      [...header, ...addedHeader],
      ...rows.map((row) => [...header.map((_, i) => row[i] ?? ''), ...added(row)]),
    ];
    // Of the file's own columns only the type is read as it is; the sides are read from the added cells.
    const mapped = Object.fromEntries(header.map((h, i) => [h, keys[i] === 'type' ? 'type' : '']));
    const addedMapping = Object.fromEntries([
      ...names.map((side) => [sideCell(side), `${side}_account_id`]),
      ...transferDirections.flatMap((direction) =>
        values.map((key) => [`\u0000${SIDE_COLUMNS[direction][key]}`, SIDE_COLUMNS[direction][key]]),
      ),
    ]) as Record<string, string>;
    const result = this.withAccounts(() =>
      super.importRows(withAdded, { ...opts, columns: { ...mapped, ...addedMapping } }),
    );
    this.importAccounts = new Map();
    const drop = (table: string[][]) =>
      table.map((row) => row.filter((_, i) => i < header.length || i >= header.length + addedHeader.length));
    return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
  }

  /**
   * Writes imported transfers, skipping copies already stored. Transfers have no unique key, so rows are counted:
   * with M stored and N imported transfers of the same type and sides, `max(0, N - M)` are kept. A row with one side
   * is a copy of that side of a stored transfer, whatever the other side and the type of that transfer are: a
   * statement loaded again finds its rows also after they were linked.
   */
  protected override write(
    rows: TransferInsert[],
    onDuplicate: DuplicatePolicy,
  ): WriteCounts<TransferDto, TransferInsert> {
    void onDuplicate;
    if (rows.length === 0) return { imported: 0, updated: 0, duplicates: [], rows: [] };
    const fieldsByKey = this.fields as Record<string, Fields[keyof Fields]>;
    const keyOf = (row: unknown, columns: readonly string[]) => {
      const values = row as Record<string, unknown>;
      return JSON.stringify(columns.map((column) => [column, fieldsByKey[column].matchKey(values[column] ?? null)]));
    };
    const whole = Object.keys(this.fields);
    const sideColumns = (direction: TransferDirection) => VALUES.map((key) => SIDE_COLUMNS[direction][key]);
    const directionsOf = (row: unknown) =>
      transferDirections.filter((direction) =>
        sideColumns(direction).some((column) => (row as Record<string, unknown>)[column] != null),
      );
    // How many stored transfers, and how many stored sides, are still not matched by a row.
    const left = new Map<string, number>();
    const count = (key: string, by: number) => left.set(key, (left.get(key) ?? 0) + by);
    for (const row of this.repository.find({})) {
      count(keyOf(row, whole), 1);
      for (const direction of directionsOf(row)) count(keyOf(row, sideColumns(direction)), 1);
    }
    const fresh = rows.filter((row) => {
      const directions = directionsOf(row);
      const sideKeys = directions.map((direction) => keyOf(row, sideColumns(direction)));
      const key = directions.length === 1 ? sideKeys[0] : keyOf(row, whole);
      if ((left.get(key) ?? 0) === 0) return true;
      // A matched transfer takes its sides with it.
      for (const used of directions.length === 1 ? [key] : [key, ...sideKeys]) count(used, -1);
      return false;
    });
    const kept = new Set(fresh);
    const { inserted } = this.repository.insert(fresh);
    return { imported: inserted.length, updated: 0, duplicates: rows.filter((row) => !kept.has(row)), rows: inserted };
  }

  /** The columns of an export file that name the account of a side. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    const side = Object.values(SIDE_NAMES).find((name) => column.startsWith(`${name}_`));
    const part = side && (column.slice(side.length + 1) as AccountPart);
    if (!side || !part || !(part in ACCOUNT_PARTS)) return super.formatField(column);
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    return (row) => {
      const account = byId.get(row[`${side}_account_id`] as number);
      return account ? ACCOUNT_PARTS[part](account) : '';
    };
  }

  /**
   * Exports the selected transfers; with a default `currency` in the selection, the converted columns hold the
   * converted amounts.
   * @param selection - explicit id list, or the list's filter DTO with sort, `excludeIds`, and `currency`.
   * @param columns - ordered column names.
   * @returns header row plus one row per selected transfer, or issues when the columns are invalid.
   */
  override export(
    selection: TableSelection<TransferFilter & { currency?: string }, ConvertedTransfer>,
    columns: TransferExportColumn[],
  ): Result<string[][]> {
    return super.export(selection as TableSelection<TransferFilter, TransferDto>, columns as TransferField[]);
  }

  /**
   * With a default `currency` in the selection, the converted columns hold the converted amounts; without one they
   * are not there, and sorting by one of them falls back to the default sort, as in `list`.
   */
  protected override exportRows(selection: TableSelection<TransferFilter, TransferDto>): object[] {
    if (Array.isArray(selection)) return super.exportRows(selection);
    const { currency } = selection as { currency?: string };
    if (!this.isDefault(currency)) return super.exportRows({ ...selection, sortBy: this.storedSort(selection.sortBy) });
    const { excludeIds, sortBy, sortOrder, ...rest } = selection;
    return this.converted.export({
      selection: { ...this.convertedFilter(rest, currency), excludeIds },
      sort: this.convertedSort(sortBy, sortOrder),
    });
  }

  /** A sort column of the transfers themselves; none for a column only the converted view has. */
  private storedSort(sortBy: unknown): TransferField | undefined {
    return this.repository.columns.includes(sortBy as TransferField) ? (sortBy as TransferField) : undefined;
  }

  /** The sort of the converted view: a side without a converted amount comes last in either order. */
  private convertedSort(sortBy: unknown, sortOrder: 'asc' | 'desc' | undefined): SortSpec<ConvertedTransfer>[] {
    const sort = this.toRepoSort(sortBy as TransferField, sortOrder, this.converted.columns);
    return (sort as SortSpec<ConvertedTransfer>[]).map((spec) =>
      String(spec.column).endsWith('_converted') ? { ...spec, nulls: 'last' as const } : spec,
    );
  }

  /** A new transfer whose type was not given is an FX when its two sides are in two currencies, else a transfer. */
  protected override withDefaults(row: Record<string, unknown>): Record<string, unknown> {
    if (row.type !== undefined) return row;
    const [sent, got] = [row.sent_currency, row.received_currency];
    return super.withDefaults({ ...row, type: sent != null && got != null && sent !== got ? 'fx' : 'transfer' });
  }

  /** A value sent as none is one not given. */
  override create(input: CreateInputOf<Fields>): Result<TransferDto> {
    const given = Object.entries(input).filter(([, value]) => value !== null);
    // The date of a side made of a transaction is the date of the transaction, which is not checked against today.
    const waived = [
      ...(input.sent_transaction_id != null ? ['sent_date'] : []),
      ...(input.received_transaction_id != null ? ['received_date'] : []),
    ];
    return withoutFutureCheck(waived, () => super.create(Object.fromEntries(given)));
  }

  /** Whether the write that goes on is one of a side following its transaction: nothing is locked. */
  private following = false;

  /**
   * Writes the values a side made of a transaction takes from it, or removes the side, after the transaction changed
   * or went away. Not listed in `methods`: `TransactionLinkService` calls it.
   * @param id - the transfer.
   * @param patch - the values of the side, by the columns of the transfer.
   * @returns the updated transfer, or the issues.
   */
  follow(id: number, patch: Partial<CreateInputOf<Fields>>): Result<TransferDto> {
    this.following = true;
    try {
      return withoutFutureCheck(['sent_date', 'received_date'], () =>
        this.sides.unlocked(() => this.update(id, patch)),
      );
    } finally {
      this.following = false;
    }
  }

  /**
   * Removes a side of a transfer: the transfer stays with its other side, and a transfer of that side alone is
   * deleted. Not listed in `methods`: `TransactionLinkService` calls it when the transaction of the side goes away.
   * @param id - the transfer.
   * @param direction - the side.
   * @returns nothing, or the issues of the write.
   */
  removeSide(id: number, direction: TransferDirection): Result<void> {
    const transfer = this.get(id);
    if (!transfer) return { ok: true, data: undefined };
    const other = direction === 'outgoing' ? transfer.incoming_id : transfer.outgoing_id;
    const result =
      other === null
        ? this.delete(id)
        : this.follow(
            id,
            Object.fromEntries(
              Object.values(SIDE_COLUMNS[direction])
                .filter((column) => column !== SIDE_COLUMNS[direction].id)
                .map((column) => [column, null]),
            ),
          );
    return result.ok ? { ok: true, data: undefined } : result;
  }

  /**
   * Updates a transfer. A side made of a transaction keeps its date, currency, and account, and its
   * transaction; the other side changes.
   * @param id - the transfer.
   * @param patch - partial values of the transfer.
   * @returns the updated transfer, or the issues.
   */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<TransferDto> {
    const stored = this.following ? null : this.get(id);
    const parsed = stored ? this.parsePatch(patch) : null;
    if (stored && parsed?.ok) {
      const values = stored as Record<string, unknown>;
      const changes = (column: string) =>
        parsed.data[column] !== undefined &&
        this.matchKey(column, parsed.data[column]) !== this.matchKey(column, values[column]);
      const issues = transferDirections.flatMap((direction) => {
        const side = SIDE_COLUMNS[direction];
        if (changes(side.transaction_id)) return [{ field: side.transaction_id, message: errorTransactionKept }];
        if (values[side.transaction_id] === null) return [];
        return LOCKED_FIELDS.map((key) => side[key] as string)
          .filter(changes)
          .map((field) => ({ field, message: errorFollows('transaction') }));
      });
      if (issues.length > 0) return { ok: false, issues };
    }
    return super.update(id, patch);
  }

  /**
   * Changes the type, the from account, and the to account of every selected transfer the change can be made to.
   * A transfer without a side for a given account, or whose result breaks a rule of a transfer, is kept as it was.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - the new type and accounts.
   * @returns how many transfers were updated and how many were kept, or the issues of the patch itself.
   */
  override batchUpdate(
    selection: TableSelection<TransferFilter, TransferDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<TransferBatchResult> {
    const batchIssues = this.batchIssues(patch);
    if (batchIssues.length > 0) return { ok: false, issues: batchIssues };
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return parsed;
    const changes = parsed.data;
    const referenceIssues = this.foreignFields.issues(changes);
    if (referenceIssues.length > 0) return { ok: false, issues: referenceIssues };
    if (Object.keys(changes).length === 0) return { ok: true, data: { updated: 0, rejected: 0 } };
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
    // The account of a side made of a transaction is the one of the transaction: the side keeps it.
    const lockedOf = (row: TransferDto) =>
      transferDirections
        .map((d) => SIDE_COLUMNS[d])
        .filter((side) => row[side.transaction_id] !== null && side.account_id in changes)
        .map((side) => side.account_id as string);
    const own = (row: TransferDto) =>
      Object.fromEntries(Object.entries(changes).filter(([key]) => !lockedOf(row).includes(key)));
    const fits = (row: TransferDto) =>
      transferDirections.every((d) => !(SIDE_COLUMNS[d].account_id in own(row)) || row[SIDE_COLUMNS[d].id] !== null) &&
      this.rowIssues({ ...row, ...own(row) }).length === 0;
    const kept = this.withAccounts(() => rows.filter(fits));
    const groups = new Map<string, number[]>();
    for (const row of kept) {
      const key = lockedOf(row).join();
      groups.set(key, [...(groups.get(key) ?? []), row.id]);
    }
    // A transfer whose every changed field is locked is not written, and not counted as updated.
    let updated = 0;
    for (const ids of groups.values()) {
      const values = own(rows.find((row) => row.id === ids[0]) as TransferDto);
      if (Object.keys(values).length === 0) continue;
      this.repository.update(ids, { ...values, origin: 'manual' });
      updated += ids.length;
    }
    const locked = rows.filter((row) => lockedOf(row).length > 0).length;
    const counts = { updated, rejected: rows.length - kept.length };
    return { ok: true, data: locked > 0 ? { ...counts, locked } : counts };
  }

  /**
   * The currencies of the sides of every transfer, whatever its year or the list's filters.
   * @returns the currency codes: default currencies in default order, then the others A→Z.
   */
  originalCurrencies(): string[] {
    return this.sides.originalCurrencies();
  }

  /**
   * The ids of the accounts of every transfer, on either side, as text, whatever its year or the list's filters.
   * @param column - `account_id`.
   * @returns the ids, each once; empty for any other column.
   */
  options(column: string): string[] {
    if (column !== 'account_id') return [];
    const ids = this.sides.accountCurrencies().map((side) => side.account);
    return [...new Set(ids)].map(String);
  }

  /** What follows the fees of merged and split transfers; nothing until it is registered. */
  private fees: TransferFeesSource | undefined;

  /** Registers what follows the fees of transfers that are merged and split. */
  setFeesSource(source: TransferFeesSource): void {
    this.fees = source;
  }

  /**
   * How many transfers have an account on either side.
   * @param accountId - the id of the account.
   * @returns the number of transfers; one with the account on both sides counts once.
   */
  countOf(accountId: number): number {
    return this.repository.totals({ ...this.toRepoFilter({ account_id: [accountId] }), column: 'id' }).count;
  }

  /**
   * Lists transfers; with a default `currency`, every row also carries the amount of each side converted into it.
   * With any `currency`, the result has a summary of what was sent and what was received in the date range.
   * @param options - filter DTO, sort, pagination, and the currency to convert into.
   * @returns paginated result with totals, and the summary when a currency was given.
   */
  override list(options: TransferListOptions = {}): TransferListResult {
    const { currency, ...rest } = options;
    if (!this.isDefault(currency)) {
      // The converted columns are not there; sorting by one of them falls back to the default sort.
      const sortBy = this.storedSort(rest.sortBy);
      const result = super.list({ ...rest, sortBy });
      const items = this.withSides(result.items);
      if (currency === undefined) return { ...result, items };
      return { ...result, items, summary: this.summary(this.toRepoFilter(rest), rest, currency) };
    }
    const page = Math.max(1, rest.page ?? 1);
    const size = Math.max(1, rest.size ?? 20);
    const filter = this.convertedFilter(rest, currency);
    const sort = this.convertedSort(rest.sortBy, rest.sortOrder);
    const result = this.converted.list({ ...filter, sort, page, size });
    return {
      ...result,
      items: this.withSides(this.foreignFields.addLabels(result.items)),
      summary: this.summary(filter as FilterOptions<TransferDto>, rest, currency),
    };
  }

  /**
   * The two totals of the matching transfers: what was sent, and what was received, in the date range. Each is
   * counted by the database, over the sides whose own date is in the range.
   * @param filter - the repository filter of the list.
   * @param range - the date range of the list.
   * @param currency - the currency asked for; the amounts are summed when it is a default one.
   */
  private summary(
    filter: FilterOptions<TransferDto>,
    range: Pick<TransferSideFilter, 'date_from' | 'date_to'>,
    currency: string,
  ): TransferSummary {
    const converted = this.isDefault(currency);
    const total = (direction: TransferDirection, amount: 'sent_converted' | 'received_converted') => {
      const { date, original_amount: own } = SIDE_COLUMNS[direction];
      // A side that does not exist has no date, and is in no range.
      const sides = {
        ...filter,
        notNull: [...(filter.notNull ?? []), date],
        ranges: [...(filter.ranges ?? []), { column: date, gte: range.date_from, lte: range.date_to }],
      };
      const totals = converted
        ? this.converted.totals({ ...(sides as FilterOptions<ConvertedTransfer>), column: amount })
        : this.repository.totals({ ...sides, column: own });
      return {
        totalAmount: converted ? totals.sum : 0,
        currency,
        unconverted: converted ? totals.count - totals.filled : totals.count,
        count: totals.count,
      };
    };
    return { sent: total('outgoing', 'sent_converted'), received: total('incoming', 'received_converted') };
  }

  /**
   * Adds to transfers the account of each side.
   * @param rows - the transfers.
   */
  private withSides<R extends Pick<TransferDto, 'from_account_id' | 'to_account_id'>>(
    rows: R[],
  ): (R & TransferSides)[] {
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const side = (id: number | null) => (id === null ? null : (byId.get(id) ?? null));
    return rows.map((row) => ({ ...row, from: side(row.from_account_id), to: side(row.to_account_id) }));
  }

  /**
   * The filters that look at both sides: a date range matches a transfer sent or received in it, an account, an
   * institution, a type of account, or a currency one that has it on either side, `amount_range` one whose sent or
   * received amount is in it (only the amount of the `has` side, when given), `sides` the transfers with both sides,
   * or with one, and `has` those that have the given side.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: TransferFilter): FilterOptions<TransferDto> {
    const options = super.toRepoFilter(filter);
    const {
      date_from: from,
      date_to: to,
      currencies,
      sides,
      has,
      amount_range: amounts,
      transaction,
      transaction_id: transactionIds,
    } = filter ?? {};
    const { account_id: accountIds, institution_id: institutionIds } = filter ?? {};
    const [out, incoming] = [SIDE_COLUMNS.outgoing, SIDE_COLUMNS.incoming];
    /** A group that holds when the column of either side is among the values; none of them matches no row. */
    const either = (column: 'account_id' | 'original_currency', values: readonly unknown[]) =>
      [out, incoming].map((side) => ({
        oneOf: [{ column: side[column], values: values.length > 0 ? values : NO_IDS }],
      }));
    const anyOf: ColumnConditions<TransferDto>[][] = [];
    const notNull: (keyof TransferDto)[] = [];
    if (from || to)
      anyOf.push([out, incoming].map((side) => ({ ranges: [{ column: side.date, gte: from, lte: to }] })));
    if (accountIds?.length || institutionIds?.length) {
      // The accounts the account filters keep: of the given institutions, among the given ones.
      const kept = this.accounts
        .choices()
        .filter((account) => !accountIds?.length || accountIds.includes(account.id))
        .filter((account) => !institutionIds?.length || institutionIds.includes(account.institution_id))
        .map((account) => account.id);
      anyOf.push(either('account_id', kept));
    }
    if (currencies?.length)
      anyOf.push(
        either(
          'original_currency',
          currencies.map((code) => code.toUpperCase()),
        ),
      );
    if (amounts)
      // With a side asked for, only its amount is compared.
      anyOf.push(
        (has ? [SIDE_COLUMNS[has]] : [out, incoming]).map((side) => ({
          ranges: [{ column: side.original_amount, gte: amounts.from, lte: amounts.to }],
        })),
      );
    if (sides === 'both') notNull.push(out.id, incoming.id);
    if (sides === 'one') anyOf.push([{ filter: { [out.id]: null } }, { filter: { [incoming.id]: null } }]);
    if (has) notNull.push(SIDE_COLUMNS[has].id);
    // A transfer with a side made of a transaction is linked.
    if (transaction === true)
      anyOf.push([out, incoming].map((side) => ({ notNull: [side.transaction_id] as (keyof TransferDto)[] })));
    if (transactionIds?.length)
      anyOf.push(
        [out, incoming].map((side) => ({
          oneOf: [{ column: side.transaction_id, values: transactionIds }],
        })),
      );
    if (transaction === false)
      anyOf.push([{ filter: { [out.transaction_id]: null, [incoming.transaction_id]: null } }]);
    return {
      ...options,
      anyOf: [...(options.anyOf ?? []), ...anyOf],
      notNull: [...(options.notNull ?? []), ...notNull],
    };
  }

  /**
   * Whether transfers can be listed in this currency: it is one of the default currencies.
   * @param currency - currency code, or undefined when none was chosen.
   */
  private isDefault(currency: string | undefined): currency is string {
    return currency !== undefined && this.currencies.defaultCodes().includes(currency);
  }

  /**
   * Repository filter of the converted view: the service filter plus the chosen currency.
   * @param filter - service filter DTO.
   * @param currency - default currency to convert into.
   */
  private convertedFilter(filter: TransferFilter, currency: string): FilterOptions<ConvertedTransfer> {
    const repo = this.toRepoFilter(filter) as FilterOptions<ConvertedTransfer>;
    return { ...repo, filter: { ...repo.filter, currency } };
  }

  /**
   * The one-sided transfers a one-sided transfer can be merged with: those with the other side only, received from
   * 1 day before its sent date to 10 days after it for an outgoing transfer, and sent from 10 days before its
   * received date to 1 day after it for an incoming one, whose amount is within 10% of its own. An amount in another currency is compared
   * by the stored rate of the date of the candidate; in one currency the received amount is never above the sent one,
   * and the candidate is on another account.
   * @param id - a transfer.
   * @param search - text to look for in the dates, the amounts, the descriptions, and the accounts; lifts the
   * limit of days and the limit of 10%.
   * @returns the candidates, closest amount first, then closest date; none for a transfer with both sides.
   */
  candidates(id: number, search?: string): Result<TransferCandidate[]> {
    const transfer = this.get(id);
    if (!transfer) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (transfer.outgoing_id !== null && transfer.incoming_id !== null) return { ok: true, data: [] };
    const outgoing = transfer.outgoing_id !== null;
    const term = search?.trim();
    const only = (row: TransferDto) => ({
      account: row.from_account_id ?? row.to_account_id,
      amount: (row.sent_amount ?? row.received_amount) as number,
      currency: (row.sent_currency ?? row.received_currency) as string,
    });
    const own = only(transfer);
    const ranked = this.repository
      .export({ selection: this.candidateFilter(transfer, term), sort: [] })
      .flatMap((row) => {
        const days = outgoing ? daysBetween(transfer.date, row.date) : daysBetween(row.date, transfer.date);
        const other = only(row);
        const same = other.currency === own.currency;
        // Money does not move from an account to itself in one currency; such a pair cannot be merged.
        if (same && other.account === own.account) return [];
        const rate = same ? 1 : (this.rates.storedRate(other.currency, own.currency, row.date)?.rate ?? null);
        // The amount of the candidate in the currency of the transfer; none without a stored rate.
        const amount = rate === null ? null : round2(other.amount * rate);
        // In one currency nothing is added on the way, as in a transfer with both sides.
        if (same && (outgoing ? other.amount > own.amount : own.amount > other.amount)) return [];
        const far = amount === null ? Infinity : round2(Math.abs(amount - own.amount));
        if (!term && far > round2(own.amount * CANDIDATE_TOLERANCE)) return [];
        return [{ row, far, days, approx_amount: same ? null : amount }];
      })
      .sort((a, b) => a.far - b.far || a.days - b.days || a.row.id - b.row.id);
    const rows = this.withSides(this.foreignFields.addLabels(ranked.map(({ row }) => row)));
    return { ok: true, data: rows.map((row, index) => ({ ...row, approx_amount: ranked[index].approx_amount })) };
  }

  /**
   * The filter of the candidates of a one-sided transfer: the transfers with the other side only, in its days. A
   * search text is looked for in the dates, the amounts, and the descriptions, and in the account of either side as
   * the tables name it.
   * @param transfer - the one-sided transfer.
   * @param term - the search text; it lifts the limit of 10 days and keeps the limit of 1 day.
   */
  private candidateFilter(transfer: TransferDto, term: string | undefined): FilterOptions<TransferDto> {
    const outgoing = transfer.outgoing_id !== null;
    const [own, other] = outgoing
      ? [SIDE_COLUMNS.outgoing, SIDE_COLUMNS.incoming]
      : [SIDE_COLUMNS.incoming, SIDE_COLUMNS.outgoing];
    // Money arrives at most a day before it left; a search lifts only the limits of 10 days and of the amount.
    const far = term ? undefined : addDays(transfer.date, outgoing ? CANDIDATE_DAYS : -CANDIDATE_DAYS);
    const days = outgoing
      ? { gte: addDays(transfer.date, -1), lte: far }
      : { gte: far, lte: addDays(transfer.date, 1) };
    const searched = this.toRepoFilter({ search: term });
    const filter: FilterOptions<TransferDto> = {
      ...searched,
      filter: { ...searched.filter, [own.id]: null },
      notNull: [...(searched.notNull ?? []), other.id],
      ranges: [...(searched.ranges ?? []), { column: other.date, ...days }],
    };
    if (!term || !filter.search) return filter;
    const wanted = term.toLowerCase();
    const ids = this.accounts
      .choices()
      .filter((account) => account.label.toLowerCase().includes(wanted))
      .map((account) => account.id);
    if (ids.length === 0) return filter;
    const orOneOf = (['from_account_id', 'to_account_id'] as const).map((column) => ({ column, values: ids }));
    return { ...filter, search: { ...filter.search, orOneOf } };
  }

  /**
   * Makes one transfer of an outgoing and an incoming one-sided transfer. The record with the earlier date is kept,
   * the smaller id on equal dates; the side of the other record moves to it, and the other record is deleted.
   * @param id - one of the two transfers.
   * @param otherId - the other one.
   * @returns the kept transfer with both sides.
   */
  merge(id: number, otherId: number): Result<TransferDto> {
    const [first, second] = [this.get(id), this.get(otherId)];
    if (!first) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (!second) return { ok: false, issues: [{ message: errorNotFound(otherId) }] };
    const both = (row: TransferDto) => row.outgoing_id !== null && row.incoming_id !== null;
    if (both(first) || both(second)) return { ok: false, issues: [{ message: BOTH_SIDES }] };
    if (first.id === second.id || (first.outgoing_id !== null) === (second.outgoing_id !== null))
      return { ok: false, issues: [{ message: OTHER_SIDE }] };
    const [out, incoming] = first.outgoing_id !== null ? [first, second] : [second, first];
    const [kept, dropped] = [out, incoming].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    // The type follows the accounts and the currencies, as in a new transfer: an ATM transfer is between an account
    // of Cash and another one, an FX between two currencies.
    const kinds = new Map(this.accounts.choices().map((account) => [account.id, account.institution_kind]));
    const cash = [out.from_account_id, incoming.to_account_id].filter((id) => kinds.get(id as number) === 'cash');
    const exchanged = out.sent_currency !== incoming.received_currency;
    const type = cash.length === 1 ? 'atm' : exchanged ? 'fx' : 'transfer';
    const merged = {
      ...out,
      type,
      ...Object.fromEntries(Object.values(SIDE_COLUMNS.incoming).map((column) => [column, incoming[column]])),
    };
    const issues = this.rowIssues(merged);
    if (issues.length > 0) return { ok: false, issues };
    const moved = (dropped === out ? out.outgoing_id : incoming.incoming_id) as number;
    return inTransaction(this.transact, () => {
      this.store.moveSide(moved, kept.id);
      this.fees?.merged(kept.id, dropped.id);
      this.store.delete([dropped.id]);
      // Written also when the type stays: both sides carry the time of the merge.
      this.store.update([kept.id], { type });
      return { ok: true, data: this.get(kept.id) as TransferDto };
    });
  }

  /**
   * Makes two one-sided transfers of a transfer with both sides: the transfer keeps what was sent, a new one of the
   * same type gets what was received.
   * @param id - a transfer with both sides.
   * @returns the two transfers.
   */
  split(id: number): Result<{ from: TransferDto; to: TransferDto }> {
    const transfer = this.get(id);
    if (!transfer) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const incoming = transfer.incoming_id;
    if (transfer.outgoing_id === null || incoming === null) return { ok: false, issues: [{ message: ONE_SIDE }] };
    return inTransaction(this.transact, () => {
      const added = this.store.add(transfer.type);
      this.store.moveSide(incoming, added);
      // The side that stays carries the time of the split too.
      this.store.update([id], { type: transfer.type });
      const [from, to] = [this.get(id) as TransferDto, this.get(added) as TransferDto];
      this.fees?.split(from, to);
      return { ok: true, data: { from, to } };
    });
  }
}
