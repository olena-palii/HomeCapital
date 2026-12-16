import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { debtDirections } from '@db';
import type {
  DebtDirection,
  DebtRecordKind,
  debtRecords,
  RateMatch,
  debts,
  ListResult,
  ReadRepository,
  Repository,
  SortSpec,
} from '@db';
import {
  CurrencyCodeField,
  DateField,
  EnumField,
  errorNotFound,
  errorSortColumn,
  ImportService,
  localDate,
  PositiveNumberField,
  StringField,
} from './core';
import type {
  BatchDeleteResult,
  CreateInputOf,
  FieldsOf,
  Issue,
  RateLookup,
  Result,
  ServiceDescription,
  SortOrder,
  StoredRates,
  Transact,
} from './core';
import type { OpenDebt } from './built-in-rules';
import type { CurrencyService } from './currencies';

export type { DebtDirection };

export const errorDeadlineBeforeStart = 'Deadline must not be before Start';
export const errorFollowsOpening = 'Follows the opening transaction';
export const errorNoOpening = 'Debt has no opening transaction';
export const errorDebtClosed = 'Debt is closed';
export const errorDebtOpen = 'Debt is open';
export const errorDebtRepaid = 'Debt is repaid';

/** A record of a debt: its opening or a repayment, with its transaction and its amount in the currency of the debt. */
export type DebtRecordLine = {
  id: number;
  kind: DebtRecordKind;
  transaction_id: number;
  date: string;
  /** Of the record, else the description the bank gave its transaction; null without one. */
  description: string | null;
  original_amount: number;
  original_currency: string;
  /** In the currency of the debt at the stored rate of its date; null without one. */
  amount: number | null;
  rate_match: RateMatch;
};

/** Whether a debt is open, closed, or open with a Deadline before today. */
export type DebtStatus = 'open' | 'closed' | 'overdue';

export type DebtDto = InferSelectModel<typeof debts>;
export type DebtInsert = InferInsertModel<typeof debts>;
/** A stored debt record, as the debts read it. */
type RecordRow = InferSelectModel<typeof debtRecords>;

/** A debt as the page Debts lists it, with what came back worked out from its records. */
export type DebtRow = {
  id: number;
  name: string;
  direction: DebtDirection;
  currency: string;
  amount: number;
  to_repay: number;
  /** What came back, in the currency of the debt. */
  repaid: number;
  /** Repaid of To repay as a percent: 0 to 100, and above when more came back. */
  progress: number;
  start: string;
  deadline: string | null;
  status: DebtStatus;
  /** The date of a Close by hand, or of the repayment that reached To repay; null while open. */
  closed_on: string | null;
  /** Of a closed debt: To repay less Amount; null while open. */
  difference: number | null;
  /** The transaction that opened the debt; null for a debt added by hand. */
  opening_transaction_id: number | null;
};

const fields = (currencyCodes: readonly string[], now: () => Date) =>
  ({
    name: new StringField('name', 50),
    direction: new EnumField('direction', debtDirections),
    currency: new CurrencyCodeField('currency', currencyCodes),
    amount: new PositiveNumberField('amount'),
    to_repay: new PositiveNumberField('to_repay').optional(),
    start: new DateField('start', now),
    deadline: new DateField('deadline', now).nullable(),
  }) as const satisfies FieldsOf<Omit<DebtDto, 'closed_on'>>;

type Fields = ReturnType<typeof fields>;

/** The columns of `DebtRow` the debts sort by; a tie goes by the name. */
const SORTABLE = [
  'id',
  'name',
  'direction',
  'currency',
  'amount',
  'to_repay',
  'repaid',
  'progress',
  'start',
  'deadline',
  'status',
  'closed_on',
  'difference',
] as const;
export type DebtSort = (typeof SORTABLE)[number];

/**
 * The debts asked for: the filters, a search by the name, the sort, and the 1-based page of `size` rows, 20 by
 * default. An empty list filters nothing.
 */
export type DebtListOptions = {
  direction?: DebtDirection[];
  status?: DebtStatus[];
  /** Only the debts without an opening transaction, or only those with one. */
  no_opening?: boolean;
  search?: string;
  sortBy?: DebtSort;
  sortOrder?: SortOrder;
  page?: number;
  size?: number;
};

/** Debts picked on the page: ids, or the filters of `list` with the rows left out. */
export type DebtSelection = number[] | (Omit<DebtListOptions, 'page' | 'size'> & { excludeIds?: number[] });

/** A repayment of a debt as the reports read it. */
export type DebtLedgerRepayment = {
  date: string;
  /** In the currency of the debt at the stored rate of its date; null without one. */
  amount: number | null;
  original_currency: string;
};

/** A debt as the reports read it: its values, the day it closed, and its repayments, oldest first. */
export type DebtLedger = Pick<
  DebtRow,
  'id' | 'name' | 'direction' | 'currency' | 'amount' | 'to_repay' | 'start' | 'deadline' | 'closed_on'
> & { repayments: DebtLedgerRepayment[] };

/**
 * What a debt still owes on a day: To repay less its repayments dated by then, in the currency of the debt. A debt
 * that starts later or is closed by then owes nothing, and none owes below zero. A repayment without a rate counts
 * as nothing.
 * @param debt - the debt with its repayments.
 * @param day - the day, `YYYY-MM-DD`.
 */
export function restOn(debt: DebtLedger, day: string): number {
  if (debt.start > day || (debt.closed_on !== null && debt.closed_on <= day)) return 0;
  let repaid = 0;
  for (const repayment of debt.repayments) if (repayment.date <= day) repaid = round2(repaid + (repayment.amount ?? 0));
  return Math.max(0, round2(debt.to_repay - repaid));
}

/** Order of names: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** The values of a debt with an opening that are those of the opening. */
const LOCKED = ['amount', 'currency', 'start'] as const;
type Locked = (typeof LOCKED)[number];

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The columns of a file of debts: those of the page. */
const EXPORT_COLUMNS = [
  'name',
  'direction',
  'currency',
  'amount',
  'to_repay',
  'repaid',
  'progress',
  'start',
  'deadline',
  'status',
  'closed_on',
  'difference',
] as const;

/** The stored debts: the checks of a write, and the file of the debts. Only `DebtService` uses it. */
class DebtStore extends ImportService<DebtDto, DebtInsert, Fields> {
  protected fields: Fields;
  /** The rows a file of the debts writes, as the page lists them; set by `DebtService`. */
  listed: (selection: unknown) => DebtRow[] = () => [];

  protected override exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  protected override exportRows(selection: unknown): object[] {
    return this.listed(selection);
  }
  protected searchColumns: (keyof DebtDto)[] = ['name'];
  protected defaultSort: SortSpec<DebtDto>[] = [{ column: 'name', order: 'asc' }];

  constructor(repository: Repository<DebtDto, DebtInsert>, currencies: CurrencyService, now?: () => Date) {
    super(repository, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      this.now,
    );
  }

  /** To repay is Amount when not given. */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return { ...row, to_repay: row.to_repay ?? row.amount };
  }

  /** A Deadline before Start is refused. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const { start, deadline } = row;
    if (typeof start === 'string' && typeof deadline === 'string' && deadline < start)
      return [{ field: 'deadline', message: errorDeadlineBeforeStart }];
    return [];
  }

  /**
   * Writes the Close by hand of a debt, or takes it away.
   * @param id - the debt.
   * @param values - the date of the Close with the To repay it fixes, or no date.
   */
  setClosed(id: number, values: { closed_on: string; to_repay: number } | { closed_on: null }): void {
    this.repository.update([id], { ...values, origin: 'manual' });
  }

  /** Every stored debt. */
  all(): DebtDto[] {
    return this.repository.find({});
  }
}

/**
 * Debts: money lent or borrowed, with what came back worked out from their records on every read.
 */
export class DebtService {
  private readonly store: DebtStore;

  /**
   * @param repository - storage of debts.
   * @param records - the debt records, which `DebtRecordService` writes.
   * @param currencies - the supported currencies.
   * @param rates - the stored rates, which a repayment in another currency is counted at.
   * @param transact - runs a write of several steps as one database transaction.
   * @param now - clock that sets today: an open debt with a Deadline before it is overdue.
   */
  constructor(
    repository: Repository<DebtDto, DebtInsert>,
    private readonly recordRows: ReadRepository<RecordRow>,
    currencies: CurrencyService,
    private readonly rates: StoredRates,
    private readonly transact: Transact,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.store = new DebtStore(repository, currencies, now);
    this.store.listed = (selection) => this.selected(selection as DebtSelection);
  }

  /**
   * What the debts take and give in files.
   * @returns the fields of Add and Edit, and the columns of `export`.
   */
  describe(): ServiceDescription {
    return this.store.describe();
  }

  /**
   * The selected debts as a CSV-shaped table, a header of the columns first.
   * @param selection - ids, or the filters of `list` with the rows left out.
   * @param columns - the columns, of those `describe` gives.
   * @returns the table, or the issues of the columns.
   */
  export(selection: DebtSelection, columns: string[]): Result<string[][]> {
    return this.store.export(selection as never, columns as never);
  }

  /** The debts of a selection, in its sort. */
  private selected(selection: DebtSelection): DebtRow[] {
    if (Array.isArray(selection)) {
      const ids = new Set(selection);
      return this.list({ size: ALL }).items.filter((row) => ids.has(row.id));
    }
    const { excludeIds = [], ...options } = selection;
    const excluded = new Set(excludeIds);
    return this.list({ ...options, page: 1, size: ALL }).items.filter((row) => !excluded.has(row.id));
  }

  /**
   * Adds a debt without an opening transaction, as Add of the page does.
   * @param input - the values of the debt; To repay is Amount when not given.
   * @returns the debt as listed, or the issues.
   */
  create(input: CreateInputOf<Fields>): Result<DebtRow> {
    const made = this.store.create(input);
    if (!made.ok) return made;
    this.written();
    return { ok: true, data: this.get(made.data.id) as DebtRow };
  }

  /**
   * Changes a debt. Amount, Currency, and Start of a debt with an opening are those of the opening: a patch that
   * changes one fails on it; one sent as it is changes nothing.
   * @param id - the debt.
   * @param patch - the values to change.
   * @returns the debt as listed, or the issues.
   */
  update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<DebtRow> {
    const debt = this.get(id);
    if (!debt) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (debt.opening_transaction_id !== null) {
      const locked = LOCKED.filter(
        (key) =>
          patch[key] !== undefined && this.store.matchKey(key, patch[key]) !== this.store.matchKey(key, debt[key]),
      );
      if (locked.length > 0)
        return { ok: false, issues: locked.map((field) => ({ field, message: errorFollowsOpening })) };
    }
    const changes = Object.fromEntries(Object.entries(patch).filter(([key]) => !LOCKED.includes(key as Locked)));
    const done = this.store.update(id, debt.opening_transaction_id === null ? patch : changes);
    if (!done.ok) return done;
    this.written();
    return { ok: true, data: this.get(id) as DebtRow };
  }

  /**
   * Closes a debt by hand: what is left is forgiven, To repay is fixed at Repaid, and the debt is closed today.
   * @param id - the debt.
   * @returns the debt as closed, or why it is not closed.
   */
  close(id: number): Result<DebtRow> {
    const debt = this.get(id);
    if (!debt) return failed(errorNotFound(id));
    if (debt.status === 'closed') return failed(errorDebtClosed);
    this.store.setClosed(id, { closed_on: localDate(this.now()), to_repay: debt.repaid });
    this.written();
    return { ok: true, data: this.get(id) as DebtRow };
  }

  /**
   * Takes a Close by hand away; To repay stays as the Close fixed it. A debt closed by its repayments stays closed.
   * @param id - the debt.
   * @returns the debt as opened, or why it is not opened.
   */
  reopen(id: number): Result<DebtRow> {
    const debt = this.get(id);
    if (!debt) return failed(errorNotFound(id));
    if (debt.status !== 'closed') return failed(errorDebtOpen);
    if (!this.store.get(id)?.closed_on) return failed(errorDebtRepaid);
    this.store.setClosed(id, { closed_on: null });
    this.written();
    return { ok: true, data: this.get(id) as DebtRow };
  }

  /** Called after a write of debts or of their records. */
  private readonly writtenListeners: (() => void)[] = [];

  /**
   * Adds a listener that is told of every write of debts or of their records: what is left of a debt changed.
   * @param listener - called after the write, in its database transaction.
   */
  onWritten(listener: () => void): void {
    this.writtenListeners.push(listener);
  }

  /** Tells the listeners of `onWritten`; `DebtRecordService` calls it after a write of records. Not in `methods`. */
  written(): void {
    for (const listener of this.writtenListeners) listener();
  }

  /**
   * The open debts with an opening, with what is left of each: what Debt repayment offers. Not in `methods`.
   * @returns the debts whose rest is above zero.
   */
  openRests(): OpenDebt[] {
    return this.rows().flatMap((row) =>
      row.status === 'closed' || row.opening_transaction_id === null || round2(row.to_repay - row.repaid) <= 0
        ? []
        : [{ id: row.id, direction: row.direction, currency: row.currency, rest: round2(row.to_repay - row.repaid) }],
    );
  }

  /**
   * What the Borrowed debts open on a day are still owed then: To repay less what their repayments by that day
   * repaid, each at the stored rate of the day in a currency, for the capital. A debt closed by then, by hand or by its
   * repayments, owes nothing, nor one that starts later. Not in `methods`.
   * @param day - the day, `YYYY-MM-DD`.
   * @param currency - the currency of the sum.
   * @returns the sum; a debt without a rate of the day counts as nothing.
   */
  owedOn(day: string, currency: string): number {
    const ledger = this.ledger();
    const rates = this.rates.storedRates(ledger.length > BULK);
    let owed = 0;
    for (const debt of ledger) {
      if (debt.direction !== 'borrowed') continue;
      const rest = restOn(debt, day);
      if (rest <= 0) continue;
      const found = rates.rate(debt.currency, currency, day);
      if (found) owed = round2(owed + rest * found.rate);
    }
    return owed;
  }

  /**
   * Every debt with its values, the day it closed, and its repayments in its currency, for the reports. Not in
   * `methods`.
   * @returns the debts by name.
   */
  ledger(): DebtLedger[] {
    const records = this.storedRecords();
    const byDebt = new Map<number, RecordRow[]>();
    for (const record of records) byDebt.set(record.debt_id, [...(byDebt.get(record.debt_id) ?? []), record]);
    const rates = this.rates.storedRates(records.length > BULK);
    const today = localDate(this.now());
    return this.store
      .all()
      .map((debt) => {
        const own = byDebt.get(debt.id) ?? [];
        const row = rowOf(debt, own, rates, today);
        return {
          id: row.id,
          name: row.name,
          direction: row.direction,
          currency: row.currency,
          amount: row.amount,
          to_repay: row.to_repay,
          start: row.start,
          deadline: row.deadline,
          closed_on: row.closed_on,
          repayments: own
            .filter((record) => record.kind === 'repayment')
            .map((record) => ({
              date: record.date,
              amount: inDebtCurrency(record, row.currency, rates),
              original_currency: record.original_currency,
            })),
        };
      })
      .sort((a, b) => NAME_ORDER.compare(a.name, b.name));
  }

  /** Called before debts are deleted, in the same database transaction. */
  private readonly deletingListeners: ((ids: number[]) => void)[] = [];

  /**
   * Adds a listener that is told of the debts about to be deleted: `DebtRecordService` deletes their records.
   * @param listener - called with the debts.
   */
  onDeleting(listener: (ids: number[]) => void): void {
    this.deletingListeners.push(listener);
  }

  /**
   * Deletes debts with their records, in one database transaction: the transactions of the records are Pending
   * again.
   * @param selection - ids, or the filters of `list` with the rows left out.
   * @returns how many were deleted.
   */
  batchDelete(selection: DebtSelection): Result<BatchDeleteResult<DebtRow>> {
    const rows = this.selected(selection);
    const ids = rows.map((row) => row.id);
    return this.transact(() => {
      for (const listener of this.deletingListeners) listener(ids);
      const done = this.store.batchDelete(ids);
      this.written();
      if (!done.ok) return done;
      const byId = new Map(rows.map((row) => [row.id, row]));
      const errors = done.data.errors.map(({ row, message }) => ({ row: byId.get(row.id) as DebtRow, message }));
      return { ok: true, data: { ...done.data, errors } };
    });
  }

  /**
   * Deletes a debt whose opening was deleted, without its records: `DebtRecordService` deleted them. Not listed in
   * `methods`.
   * @param id - the debt.
   */
  removeOpened(id: number): void {
    this.store.delete(id);
    this.written();
  }

  /** Reads the descriptions of transactions; none until `createServices` sets it. */
  private descriptions: (ids: number[]) => Map<number, string | null> = () => new Map();

  /**
   * Sets what reads the descriptions the bank gave transactions, for the lines of `records`.
   * @param read - by the id of each transaction.
   */
  setTransactionsSource(read: (ids: number[]) => Map<number, string | null>): void {
    this.descriptions = read;
  }

  /**
   * The records of a debt: its opening and its repayments, oldest first.
   * @param id - the debt.
   * @returns none for an unknown debt.
   */
  records(id: number): DebtRecordLine[] {
    const debt = this.get(id);
    if (!debt) return [];
    const rows = this.storedRecords(id);
    const rates = this.rates.storedRates(rows.length > BULK);
    const descriptions = this.descriptions(
      rows.flatMap((row) => (row.transaction_id === null ? [] : [row.transaction_id])),
    );
    return rows.map((row) => {
      const found = rates.rate(row.original_currency, debt.currency, row.date);
      return {
        id: row.id,
        kind: row.kind,
        transaction_id: row.transaction_id as number,
        date: row.date,
        description: row.description ?? descriptions.get(row.transaction_id as number) ?? null,
        original_amount: row.original_amount,
        original_currency: row.original_currency,
        amount: found ? round2(row.original_amount * found.rate) : null,
        rate_match: found ? found.match : 'missing',
      };
    });
  }

  /** The stored records of debts, oldest first: of one debt, or of all. */
  private storedRecords(debtId?: number): RecordRow[] {
    return this.recordRows.export({
      selection: debtId === undefined ? {} : { filter: { debt_id: debtId } },
      sort: [
        { column: 'date', order: 'asc' },
        { column: 'id', order: 'asc' },
      ],
    });
  }

  /**
   * The debts of a page.
   * @param options - the filters, the search, the sort, and the page.
   * @throws Error when `sortBy` is not a sortable column.
   */
  list(options: DebtListOptions = {}): ListResult<DebtRow> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? 20);
    const sortBy = options.sortBy ?? 'name';
    if (!SORTABLE.includes(sortBy)) throw new Error(errorSortColumn(String(sortBy), SORTABLE));
    const sign = options.sortOrder === 'desc' ? -1 : 1;
    const term = options.search?.trim().toLowerCase() ?? '';
    const rows = this.rows()
      .filter((row) => !options.direction?.length || options.direction.includes(row.direction))
      .filter((row) => !options.status?.length || options.status.includes(row.status))
      .filter((row) => options.no_opening === undefined || options.no_opening === (row.opening_transaction_id === null))
      .filter((row) => !term || row.name.toLowerCase().includes(term))
      .sort((a, b) => compare(a[sortBy], b[sortBy], sign) || NAME_ORDER.compare(a.name, b.name));
    return {
      items: rows.slice((page - 1) * size, page * size),
      total: rows.length,
      totalPages: Math.ceil(rows.length / size),
      page,
      size,
    };
  }

  /**
   * One debt.
   * @param id - the debt.
   * @returns undefined for an unknown debt.
   */
  get(id: number): DebtRow | undefined {
    return this.rows().find((row) => row.id === id);
  }

  /** Every debt with what came back. */
  private rows(): DebtRow[] {
    const today = localDate(this.now());
    const records = this.storedRecords();
    const byDebt = new Map<number, RecordRow[]>();
    for (const record of records) byDebt.set(record.debt_id, [...(byDebt.get(record.debt_id) ?? []), record]);
    const rates = this.rates.storedRates(records.length > BULK);
    return this.store
      .all()
      .map((debt) => rowOf(debt, byDebt.get(debt.id) ?? [], rates, today))
      .sort((a, b) => NAME_ORDER.compare(a.name, b.name));
  }
}

/**
 * Two values of a column: numbers by value, text by name order, empty values last in either order.
 * @param sign - 1 for ascending, -1 for descending.
 */
function compare(a: string | number | null, b: string | number | null, sign: number): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return sign * (a - b);
  return sign * NAME_ORDER.compare(String(a), String(b));
}

function failed<T>(message: string): Result<T> {
  return { ok: false, issues: [{ message }] };
}

/** Debt records above which the rates are read per currency pair. */
const BULK = 50;

const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

/**
 * A repayment in the currency of its debt, at the stored rate of its date.
 * @returns null without a stored rate.
 */
function inDebtCurrency(record: RecordRow, currency: string, rates: RateLookup): number | null {
  const found = rates.rate(record.original_currency, currency, record.date);
  return found ? round2(record.original_amount * found.rate) : null;
}

/**
 * A debt as listed: Amount, Currency, and Start of a debt with an opening are those of the opening; Repaid is the sum
 * of its repayments in its currency, and it is closed on the date of the repayment that reached To repay.
 * @param debt - the stored debt.
 * @param records - its records, oldest first.
 * @param rates - the stored rates of this read.
 * @param today - the day an open debt with a Deadline before it is overdue.
 */
function rowOf(debt: DebtDto, records: RecordRow[], rates: RateLookup, today: string): DebtRow {
  const opening = records.find((record) => record.kind === 'opening') ?? null;
  const currency = opening?.original_currency ?? debt.currency;
  let repaid = 0;
  let reached: string | null = null;
  for (const record of records) {
    if (record.kind !== 'repayment') continue;
    repaid = round2(repaid + (inDebtCurrency(record, currency, rates) ?? 0));
    if (reached === null && repaid >= round2(debt.to_repay)) reached = record.date;
  }
  const closedOn = debt.closed_on ?? reached;
  return {
    id: debt.id,
    name: debt.name,
    direction: debt.direction,
    currency,
    amount: opening?.original_amount ?? debt.amount,
    to_repay: debt.to_repay,
    repaid,
    progress: debt.to_repay === 0 ? 0 : round2((repaid / debt.to_repay) * 100),
    start: opening?.date ?? debt.start,
    deadline: debt.deadline,
    status: closedOn ? 'closed' : debt.deadline !== null && debt.deadline < today ? 'overdue' : 'open',
    closed_on: closedOn,
    difference: closedOn ? round2(debt.to_repay - (opening?.original_amount ?? debt.amount)) : null,
    opening_transaction_id: opening?.transaction_id ?? null,
  };
}
