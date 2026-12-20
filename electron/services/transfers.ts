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

const MERGE_SEARCH_DAYS = 10;
const MERGE_AMOUNT_TOLERANCE = 0.1;
const MAX_EARLY_ARRIVAL_DAYS = 1;
const DAY = 24 * 60 * 60 * 1000;

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

const round2 = (amount: number) => Math.round(amount * 100) / 100;

const SIDE_NAMES = { outgoing: 'from', incoming: 'to' } as const;
type SideName = (typeof SIDE_NAMES)[TransferDirection];

const REQUIRED_SIDE_VALUES = ['account_id', 'date', 'original_amount', 'original_currency'] as const;
const SIDE_VALUES = [...REQUIRED_SIDE_VALUES, 'description'] as const;

const ACCOUNT_PARTS = {
  institution: (account: AccountChoice) => account.institution_name,
  account: (account: AccountChoice) => account.name,
  account_number: (account: AccountChoice) => account.account_number ?? account.iban ?? '',
} as const;
type AccountPart = keyof typeof ACCOUNT_PARTS;
const PARTS = Object.keys(ACCOUNT_PARTS) as AccountPart[];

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

const STATEMENT_ROW_COLUMNS = {
  date: 'date',
  original_amount: 'amount',
  original_currency: 'amount_currency',
  description: 'description',
} as const;

const SIDE_FILE_COLUMNS = transferDirections.flatMap(fileColumns);
const IMPORT_COLUMNS = ['type', 'direction', ...Object.values(STATEMENT_ROW_COLUMNS), ...PARTS, ...SIDE_FILE_COLUMNS];
const EXPORT_COLUMNS = ['type', ...SIDE_FILE_COLUMNS, 'sent_converted', 'received_converted', 'currency'];

const MINUS = /^\s*[-\u2212]\s*/;

const isMoneyOut = (cell: string) => MINUS.test(cell) || !/[1-9]/.test(cell);

const errorDirection = (value: string) =>
  `Invalid direction: ${value}. Expected format: ${transferDirections.join(' | ')}`;

const addedAccountHeader = (side: SideName) => `\u0000${side}`;

const SIDE_FAILURE_PREFIX = '\u0000no-account:';

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const NO_MATCHING_IDS = [-1];

export type TransferDto = TransferRow;
export type { TransferInsert };
export type TransferField = keyof TransferDto;
export type TransferExportColumn =
  TransferField | `${SideName}_${AccountPart}` | 'sent_converted' | 'received_converted' | 'currency';
type ConvertedSides = Pick<
  (typeof transfersView)['$inferSelect'],
  'currency' | 'sent_converted' | 'sent_rate_match' | 'received_converted' | 'received_rate_match'
>;
type ConvertedTransfer = TransferRow & ConvertedSides;
export type TransferSides = { from: AccountChoice | null; to: AccountChoice | null };
export type TransferListRow = TransferDto & Partial<ConvertedSides> & LabelsOf<Fields> & TransferSides;
export type TransferCandidate = TransferListRow & { approx_amount: number | null };

export type TransferSideFilter = {
  date_from?: string;
  date_to?: string;
  account_id?: number[];
  institution_id?: number[];
  currencies?: string[];
  amount_range?: AmountRange;
  sides?: 'both' | 'one';
  has?: TransferDirection;
  transaction?: boolean;
  transaction_id?: number[];
};
export type TransferTotal = ListSummary & { count: number };
export type TransferSummary = { sent: TransferTotal; received: TransferTotal };
export type TransferBatchResult = { updated: number; rejected: number; locked?: number };

type TransferFilter = FilterDtoOf<Fields> & TransferSideFilter;
export type TransferListOptions = ListOptions<TransferFilter, ConvertedTransfer> & { currency?: string };
export type TransferListResult = ListResult<TransferListRow> & { summary?: TransferSummary };

export interface TransferFeesSource {
  merged(keptId: number, droppedId: number): void;
  split(from: TransferDto, to: TransferDto): void;
}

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

  private importAccountIdsByLabel = new Map<string, number>();

  private accountsReadOnce: Map<number, AccountChoice> | null = null;

  private withAccountsReadOnce<T>(run: () => T): T {
    this.accountsReadOnce = new Map(this.accounts.choices().map((account) => [account.id, account]));
    try {
      return run();
    } finally {
      this.accountsReadOnce = null;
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
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      this.now,
    );
  }

  override describe(): ServiceDescription {
    return { ...super.describe(), importFields: { required: [], optional: [...IMPORT_COLUMNS] } };
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const accounts = this.accountsReadOnce ?? new Map(this.accounts.choices().map((account) => [account.id, account]));
    const sides = transferDirections.map((direction) => {
      const columns = SIDE_COLUMNS[direction];
      const cell = row[columns.account_id];
      const failure =
        typeof cell === 'string' && cell.startsWith(SIDE_FAILURE_PREFIX)
          ? cell.slice(SIDE_FAILURE_PREFIX.length)
          : null;
      const id =
        typeof cell === 'string' ? this.importAccountIdsByLabel.get(cell) : (cell as number | null | undefined);
      return {
        columns,
        failure,
        account: id == null ? undefined : accounts.get(id),
        exists: SIDE_VALUES.some((key) => row[columns[key]] != null),
        date: row[columns.date] as string | null | undefined,
        amount: row[columns.original_amount] as number | null | undefined,
        currency: row[columns.original_currency] as string | null | undefined,
      };
    });
    const failures = sides.flatMap((side) =>
      side.failure === null ? [] : [{ field: side.columns.account_id, message: side.failure }],
    );
    if (failures.length > 0) return failures;
    if (!sides.some((side) => side.exists)) return [{ message: errorTransferSide }];
    const issues: Issue[] = [];
    for (const side of sides.filter((s) => s.exists)) {
      for (const key of REQUIRED_SIDE_VALUES) {
        const field = side.columns[key];
        if (row[field] == null) issues.push({ field, message: errorRequired(field.replace(/_id$/, '')) });
      }
      const currency = side.account?.currency;
      if (currency && side.currency && currency !== side.currency)
        issues.push({ field: side.columns.original_currency, message: `${currency} Account is selected` });
    }
    const [out, incoming] = sides;
    if (issues.length > 0 || !out.exists || !incoming.exists) return issues;
    if ((incoming.date as string) < addDays(out.date as string, -MAX_EARLY_ARRIVAL_DAYS))
      issues.push({ field: 'received_date', message: RECEIVED_EARLY });
    const oneCurrency = out.currency === incoming.currency;
    if (oneCurrency && (incoming.amount as number) > (out.amount as number))
      issues.push({ field: 'received_amount', message: RECEIVED_MORE });
    if (out.account && out.account.id === incoming.account?.id && out.currency === incoming.currency)
      issues.push({ field: 'to_account_id', message: SAME_ACCOUNT });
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

  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    const mappedKeys = header.map((h) => (columns ? (columns[h] ?? '') : h));
    const labels = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    const names = Object.values(SIDE_NAMES);
    const values = ['date', 'original_amount', 'original_currency', 'description'] as const;
    this.importAccountIdsByLabel = new Map();
    const labelsLookedUp = new Map<string, string>();
    const cell = (row: string[], key: string) => {
      const index = mappedKeys.indexOf(key);
      return index < 0 ? '' : (row[index] ?? '').trim();
    };
    const addedCells = (row: string[]): string[] => {
      const given = cell(row, 'direction').toLowerCase();
      const namesStatementSide = [
        STATEMENT_ROW_COLUMNS.original_amount,
        STATEMENT_ROW_COLUMNS.original_currency,
        ...PARTS,
      ].some((key) => cell(row, key) !== '');
      let statementSide: TransferDirection | null = null;
      if (namesStatementSide && given === '')
        statementSide = isMoneyOut(cell(row, STATEMENT_ROW_COLUMNS.original_amount)) ? 'outgoing' : 'incoming';
      else if (namesStatementSide && transferDirections.includes(given as TransferDirection))
        statementSide = given as TransferDirection;
      else if (namesStatementSide)
        return [
          SIDE_FAILURE_PREFIX + errorDirection(cell(row, 'direction')),
          '',
          ...names.flatMap(() => values.map(() => '')),
        ];
      const of = (direction: TransferDirection, key: string, neutral: string) =>
        cell(row, key) || (statementSide === direction ? neutral : '');
      const accountOf = (direction: TransferDirection) => {
        const name = SIDE_NAMES[direction];
        const [institution, account, number] = PARTS.map((part) => of(direction, `${name}_${part}`, cell(row, part)));
        if ([institution, account, number].every((text) => text === '')) return '';
        const key = JSON.stringify([name, institution, account, number]);
        const known = labelsLookedUp.get(key);
        if (known !== undefined) return known;
        const found = this.accounts.lookup({ institution, name: account, number }, `${name} account`);
        const label = found.ok ? (labels.get(found.data.id) as string) : SIDE_FAILURE_PREFIX + found.issues[0].message;
        if (found.ok) this.importAccountIdsByLabel.set(label, found.data.id);
        labelsLookedUp.set(key, label);
        return label;
      };
      const hasSide = (direction: TransferDirection) =>
        statementSide === direction ||
        [...PARTS.map((part) => `${SIDE_NAMES[direction]}_${part}`), ...Object.values(SIDE_COLUMNS[direction])].some(
          (key) => cell(row, key) !== '',
        );
      const dateOf = (direction: TransferDirection) => {
        const other = direction === 'outgoing' ? 'incoming' : 'outgoing';
        const date = cell(row, SIDE_COLUMNS[direction].date);
        if (date !== '' || !hasSide(direction)) return date;
        return cell(row, STATEMENT_ROW_COLUMNS.date) || cell(row, SIDE_COLUMNS[other].date);
      };
      const valueOf = (direction: TransferDirection, key: (typeof values)[number]) => {
        if (key === 'date') return dateOf(direction);
        const neutral = cell(row, STATEMENT_ROW_COLUMNS[key]);
        if (key === 'description')
          return cell(row, SIDE_COLUMNS[direction].description) || (hasSide(direction) ? neutral : '');
        const amountWithoutSign = neutral.replace(MINUS, '');
        return of(direction, SIDE_COLUMNS[direction][key], key === 'original_amount' ? amountWithoutSign : neutral);
      };
      return [
        ...transferDirections.map(accountOf),
        ...transferDirections.flatMap((direction) => values.map((key) => valueOf(direction, key))),
      ];
    };
    const addedHeader = [
      ...names.map(addedAccountHeader),
      ...transferDirections.flatMap((direction) => values.map((key) => `\u0000${SIDE_COLUMNS[direction][key]}`)),
    ];
    const withAdded = [
      [...header, ...addedHeader],
      ...rows.map((row) => [...header.map((_, i) => row[i] ?? ''), ...addedCells(row)]),
    ];
    const ownColumnsReadOnlyType = Object.fromEntries(
      header.map((h, i) => [h, mappedKeys[i] === 'type' ? 'type' : '']),
    );
    const addedMapping = Object.fromEntries([
      ...names.map((side) => [addedAccountHeader(side), `${side}_account_id`]),
      ...transferDirections.flatMap((direction) =>
        values.map((key) => [`\u0000${SIDE_COLUMNS[direction][key]}`, SIDE_COLUMNS[direction][key]]),
      ),
    ]) as Record<string, string>;
    const result = this.withAccountsReadOnce(() =>
      super.importRows(withAdded, { ...opts, columns: { ...ownColumnsReadOnlyType, ...addedMapping } }),
    );
    this.importAccountIdsByLabel = new Map();
    const drop = (table: string[][]) =>
      table.map((row) => row.filter((_, i) => i < header.length || i >= header.length + addedHeader.length));
    return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
  }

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
    const sideColumns = (direction: TransferDirection) => SIDE_VALUES.map((key) => SIDE_COLUMNS[direction][key]);
    const directionsOf = (row: unknown) =>
      transferDirections.filter((direction) =>
        sideColumns(direction).some((column) => (row as Record<string, unknown>)[column] != null),
      );
    const unmatchedStored = new Map<string, number>();
    const count = (key: string, by: number) => unmatchedStored.set(key, (unmatchedStored.get(key) ?? 0) + by);
    for (const row of this.repository.find({})) {
      count(keyOf(row, whole), 1);
      for (const direction of directionsOf(row)) count(keyOf(row, sideColumns(direction)), 1);
    }
    const fresh = rows.filter((row) => {
      const directions = directionsOf(row);
      const sideKeys = directions.map((direction) => keyOf(row, sideColumns(direction)));
      const key = directions.length === 1 ? sideKeys[0] : keyOf(row, whole);
      if ((unmatchedStored.get(key) ?? 0) === 0) return true;
      const matchedWithItsSides = directions.length === 1 ? [key] : [key, ...sideKeys];
      for (const used of matchedWithItsSides) count(used, -1);
      return false;
    });
    const kept = new Set(fresh);
    const { inserted } = this.repository.insert(fresh);
    return { imported: inserted.length, updated: 0, duplicates: rows.filter((row) => !kept.has(row)), rows: inserted };
  }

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

  override export(
    selection: TableSelection<TransferFilter & { currency?: string }, ConvertedTransfer>,
    columns: TransferExportColumn[],
  ): Result<string[][]> {
    return super.export(selection as TableSelection<TransferFilter, TransferDto>, columns as TransferField[]);
  }

  protected override exportRows(selection: TableSelection<TransferFilter, TransferDto>): object[] {
    if (Array.isArray(selection)) return super.exportRows(selection);
    const { currency } = selection as { currency?: string };
    if (!this.isDefaultCurrency(currency))
      return super.exportRows({ ...selection, sortBy: this.storedSort(selection.sortBy) });
    const { excludeIds, sortBy, sortOrder, ...rest } = selection;
    return this.converted.export({
      selection: { ...this.convertedFilter(rest, currency), excludeIds },
      sort: this.convertedSort(sortBy, sortOrder),
    });
  }

  private storedSort(sortBy: unknown): TransferField | undefined {
    return this.repository.columns.includes(sortBy as TransferField) ? (sortBy as TransferField) : undefined;
  }

  private convertedSort(sortBy: unknown, sortOrder: 'asc' | 'desc' | undefined): SortSpec<ConvertedTransfer>[] {
    const sort = this.toRepoSort(sortBy as TransferField, sortOrder, this.converted.columns);
    return (sort as SortSpec<ConvertedTransfer>[]).map((spec) =>
      String(spec.column).endsWith('_converted') ? { ...spec, nulls: 'last' as const } : spec,
    );
  }

  protected override withDefaults(row: Record<string, unknown>): Record<string, unknown> {
    if (row.type !== undefined) return row;
    const [sent, got] = [row.sent_currency, row.received_currency];
    return super.withDefaults({ ...row, type: sent != null && got != null && sent !== got ? 'fx' : 'transfer' });
  }

  override create(input: CreateInputOf<Fields>): Result<TransferDto> {
    const nullsAsNotGiven = Object.entries(input).filter(([, value]) => value !== null);
    const datesTakenFromTransaction = [
      ...(input.sent_transaction_id != null ? ['sent_date'] : []),
      ...(input.received_transaction_id != null ? ['received_date'] : []),
    ];
    return withoutFutureCheck(datesTakenFromTransaction, () => super.create(Object.fromEntries(nullsAsNotGiven)));
  }

  private followingTransaction = false;

  follow(id: number, patch: Partial<CreateInputOf<Fields>>): Result<TransferDto> {
    this.followingTransaction = true;
    try {
      return withoutFutureCheck(['sent_date', 'received_date'], () =>
        this.sides.unlocked(() => this.update(id, patch)),
      );
    } finally {
      this.followingTransaction = false;
    }
  }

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

  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<TransferDto> {
    const stored = this.followingTransaction ? null : this.get(id);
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
    const accountsKeptByTransaction = (row: TransferDto) =>
      transferDirections
        .map((d) => SIDE_COLUMNS[d])
        .filter((side) => row[side.transaction_id] !== null && side.account_id in changes)
        .map((side) => side.account_id as string);
    const unlockedChanges = (row: TransferDto) =>
      Object.fromEntries(Object.entries(changes).filter(([key]) => !accountsKeptByTransaction(row).includes(key)));
    const fits = (row: TransferDto) =>
      transferDirections.every(
        (d) => !(SIDE_COLUMNS[d].account_id in unlockedChanges(row)) || row[SIDE_COLUMNS[d].id] !== null,
      ) && this.rowIssues({ ...row, ...unlockedChanges(row) }).length === 0;
    const kept = this.withAccountsReadOnce(() => rows.filter(fits));
    const groups = new Map<string, number[]>();
    for (const row of kept) {
      const key = accountsKeptByTransaction(row).join();
      groups.set(key, [...(groups.get(key) ?? []), row.id]);
    }
    let updated = 0;
    for (const ids of groups.values()) {
      const values = unlockedChanges(rows.find((row) => row.id === ids[0]) as TransferDto);
      const everyChangeLocked = Object.keys(values).length === 0;
      if (everyChangeLocked) continue;
      this.repository.update(ids, { ...values, origin: 'manual' });
      updated += ids.length;
    }
    const locked = rows.filter((row) => accountsKeptByTransaction(row).length > 0).length;
    const counts = { updated, rejected: rows.length - kept.length };
    return { ok: true, data: locked > 0 ? { ...counts, locked } : counts };
  }

  originalCurrencies(): string[] {
    return this.sides.originalCurrencies();
  }

  options(column: string): string[] {
    if (column !== 'account_id') return [];
    const ids = this.sides.accountCurrencies().map((side) => side.account);
    return [...new Set(ids)].map(String);
  }

  private fees: TransferFeesSource | undefined;

  setFeesSource(source: TransferFeesSource): void {
    this.fees = source;
  }

  countOf(accountId: number): number {
    return this.repository.totals({ ...this.toRepoFilter({ account_id: [accountId] }), column: 'id' }).count;
  }

  override list(options: TransferListOptions = {}): TransferListResult {
    const { currency, ...rest } = options;
    if (!this.isDefaultCurrency(currency)) {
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

  private summary(
    filter: FilterOptions<TransferDto>,
    range: Pick<TransferSideFilter, 'date_from' | 'date_to'>,
    currency: string,
  ): TransferSummary {
    const converted = this.isDefaultCurrency(currency);
    const total = (direction: TransferDirection, amount: 'sent_converted' | 'received_converted') => {
      const { date, original_amount: own } = SIDE_COLUMNS[direction];
      const existingSidesInRange = {
        ...filter,
        notNull: [...(filter.notNull ?? []), date],
        ranges: [...(filter.ranges ?? []), { column: date, gte: range.date_from, lte: range.date_to }],
      };
      const totals = converted
        ? this.converted.totals({ ...(existingSidesInRange as FilterOptions<ConvertedTransfer>), column: amount })
        : this.repository.totals({ ...existingSidesInRange, column: own });
      return {
        totalAmount: converted ? totals.sum : 0,
        currency,
        unconverted: converted ? totals.count - totals.filled : totals.count,
        count: totals.count,
      };
    };
    return { sent: total('outgoing', 'sent_converted'), received: total('incoming', 'received_converted') };
  }

  private withSides<R extends Pick<TransferDto, 'from_account_id' | 'to_account_id'>>(
    rows: R[],
  ): (R & TransferSides)[] {
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const side = (id: number | null) => (id === null ? null : (byId.get(id) ?? null));
    return rows.map((row) => ({ ...row, from: side(row.from_account_id), to: side(row.to_account_id) }));
  }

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
    const either = (column: 'account_id' | 'original_currency', values: readonly unknown[]) =>
      [out, incoming].map((side) => ({
        oneOf: [{ column: side[column], values: values.length > 0 ? values : NO_MATCHING_IDS }],
      }));
    const anyOf: ColumnConditions<TransferDto>[][] = [];
    const notNull: (keyof TransferDto)[] = [];
    if (from || to)
      anyOf.push([out, incoming].map((side) => ({ ranges: [{ column: side.date, gte: from, lte: to }] })));
    if (accountIds?.length || institutionIds?.length) {
      const keptAccountIds = this.accounts
        .choices()
        .filter((account) => !accountIds?.length || accountIds.includes(account.id))
        .filter((account) => !institutionIds?.length || institutionIds.includes(account.institution_id))
        .map((account) => account.id);
      anyOf.push(either('account_id', keptAccountIds));
    }
    if (currencies?.length)
      anyOf.push(
        either(
          'original_currency',
          currencies.map((code) => code.toUpperCase()),
        ),
      );
    if (amounts)
      anyOf.push(
        (has ? [SIDE_COLUMNS[has]] : [out, incoming]).map((side) => ({
          ranges: [{ column: side.original_amount, gte: amounts.from, lte: amounts.to }],
        })),
      );
    if (sides === 'both') notNull.push(out.id, incoming.id);
    if (sides === 'one') anyOf.push([{ filter: { [out.id]: null } }, { filter: { [incoming.id]: null } }]);
    if (has) notNull.push(SIDE_COLUMNS[has].id);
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

  private isDefaultCurrency(currency: string | undefined): currency is string {
    return currency !== undefined && this.currencies.defaultCodes().includes(currency);
  }

  private convertedFilter(filter: TransferFilter, currency: string): FilterOptions<ConvertedTransfer> {
    const repo = this.toRepoFilter(filter) as FilterOptions<ConvertedTransfer>;
    return { ...repo, filter: { ...repo.filter, currency } };
  }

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
        const sameAccountSameCurrency = same && other.account === own.account;
        if (sameAccountSameCurrency) return [];
        const rate = same ? 1 : (this.rates.storedRate(other.currency, own.currency, row.date)?.rate ?? null);
        const amountInOwnCurrency = rate === null ? null : round2(other.amount * rate);
        if (same && (outgoing ? other.amount > own.amount : own.amount > other.amount)) return [];
        const far = amountInOwnCurrency === null ? Infinity : round2(Math.abs(amountInOwnCurrency - own.amount));
        if (!term && far > round2(own.amount * MERGE_AMOUNT_TOLERANCE)) return [];
        return [{ row, far, days, approx_amount: same ? null : amountInOwnCurrency }];
      })
      .sort((a, b) => a.far - b.far || a.days - b.days || a.row.id - b.row.id);
    const rows = this.withSides(this.foreignFields.addLabels(ranked.map(({ row }) => row)));
    return { ok: true, data: rows.map((row, index) => ({ ...row, approx_amount: ranked[index].approx_amount })) };
  }

  private candidateFilter(transfer: TransferDto, term: string | undefined): FilterOptions<TransferDto> {
    const outgoing = transfer.outgoing_id !== null;
    const [own, other] = outgoing
      ? [SIDE_COLUMNS.outgoing, SIDE_COLUMNS.incoming]
      : [SIDE_COLUMNS.incoming, SIDE_COLUMNS.outgoing];
    const searchDaysEnd = term ? undefined : addDays(transfer.date, outgoing ? MERGE_SEARCH_DAYS : -MERGE_SEARCH_DAYS);
    const days = outgoing
      ? { gte: addDays(transfer.date, -MAX_EARLY_ARRIVAL_DAYS), lte: searchDaysEnd }
      : { gte: searchDaysEnd, lte: addDays(transfer.date, MAX_EARLY_ARRIVAL_DAYS) };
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
      this.writeTypeStampingUpdateTime(kept.id, type);
      return { ok: true, data: this.get(kept.id) as TransferDto };
    });
  }

  split(id: number): Result<{ from: TransferDto; to: TransferDto }> {
    const transfer = this.get(id);
    if (!transfer) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const incoming = transfer.incoming_id;
    if (transfer.outgoing_id === null || incoming === null) return { ok: false, issues: [{ message: ONE_SIDE }] };
    return inTransaction(this.transact, () => {
      const added = this.store.add(transfer.type);
      this.store.moveSide(incoming, added);
      this.writeTypeStampingUpdateTime(id, transfer.type);
      const [from, to] = [this.get(id) as TransferDto, this.get(added) as TransferDto];
      this.fees?.split(from, to);
      return { ok: true, data: { from, to } };
    });
  }

  private writeTypeStampingUpdateTime(id: number, type: TransferDto['type']): void {
    this.store.update([id], { type });
  }
}
