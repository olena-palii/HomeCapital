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

export type DebtRecordLine = {
  id: number;
  kind: DebtRecordKind;
  transaction_id: number;
  date: string;
  description: string | null;
  original_amount: number;
  original_currency: string;
  amount: number | null;
  rate_match: RateMatch;
};

export type DebtStatus = 'open' | 'closed' | 'overdue';

export type DebtDto = InferSelectModel<typeof debts>;
export type DebtInsert = InferInsertModel<typeof debts>;
type RecordRow = InferSelectModel<typeof debtRecords>;

export type DebtRow = {
  id: number;
  name: string;
  direction: DebtDirection;
  currency: string;
  amount: number;
  to_repay: number;
  repaid: number;
  progress: number;
  start: string;
  deadline: string | null;
  status: DebtStatus;
  closed_on: string | null;
  difference: number | null;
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

export type DebtListOptions = {
  direction?: DebtDirection[];
  status?: DebtStatus[];
  no_opening?: boolean;
  search?: string;
  sortBy?: DebtSort;
  sortOrder?: SortOrder;
  page?: number;
  size?: number;
};

export type DebtSelection = number[] | (Omit<DebtListOptions, 'page' | 'size'> & { excludeIds?: number[] });

export type DebtLedgerRepayment = {
  date: string;
  amount: number | null;
  original_currency: string;
};

export type DebtLedger = Pick<
  DebtRow,
  'id' | 'name' | 'direction' | 'currency' | 'amount' | 'to_repay' | 'start' | 'deadline' | 'closed_on'
> & { repayments: DebtLedgerRepayment[] };

export function restOn(debt: DebtLedger, day: string): number {
  if (debt.start > day || (debt.closed_on !== null && debt.closed_on <= day)) return 0;
  let repaid = 0;
  for (const repayment of debt.repayments) if (repayment.date <= day) repaid = round2(repaid + (repayment.amount ?? 0));
  return Math.max(0, round2(debt.to_repay - repaid));
}

const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const FROM_OPENING = ['amount', 'currency', 'start'] as const;
type FromOpening = (typeof FROM_OPENING)[number];

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const DEFAULT_PAGE_SIZE = 20;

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

class DebtStore extends ImportService<DebtDto, DebtInsert, Fields> {
  protected fields: Fields;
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
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      this.now,
    );
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return { ...row, to_repay: row.to_repay ?? row.amount };
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const { start, deadline } = row;
    if (typeof start === 'string' && typeof deadline === 'string' && deadline < start)
      return [{ field: 'deadline', message: errorDeadlineBeforeStart }];
    return [];
  }

  setClosed(id: number, values: { closed_on: string; to_repay: number } | { closed_on: null }): void {
    this.repository.update([id], { ...values, origin: 'manual' });
  }

  all(): DebtDto[] {
    return this.repository.find({});
  }
}

export class DebtService {
  private readonly store: DebtStore;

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

  describe(): ServiceDescription {
    return this.store.describe();
  }

  export(selection: DebtSelection, columns: string[]): Result<string[][]> {
    return this.store.export(selection as never, columns as never);
  }

  private selected(selection: DebtSelection): DebtRow[] {
    if (Array.isArray(selection)) {
      const ids = new Set(selection);
      return this.list({ size: ALL_ROWS }).items.filter((row) => ids.has(row.id));
    }
    const { excludeIds = [], ...options } = selection;
    const excluded = new Set(excludeIds);
    return this.list({ ...options, page: 1, size: ALL_ROWS }).items.filter((row) => !excluded.has(row.id));
  }

  create(input: CreateInputOf<Fields>): Result<DebtRow> {
    const made = this.store.create(input);
    if (!made.ok) return made;
    this.written();
    return { ok: true, data: this.get(made.data.id) as DebtRow };
  }

  update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<DebtRow> {
    const debt = this.get(id);
    if (!debt) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (debt.opening_transaction_id !== null) {
      const changedFromOpening = FROM_OPENING.filter(
        (key) =>
          patch[key] !== undefined && this.store.matchKey(key, patch[key]) !== this.store.matchKey(key, debt[key]),
      );
      if (changedFromOpening.length > 0)
        return { ok: false, issues: changedFromOpening.map((field) => ({ field, message: errorFollowsOpening })) };
    }
    const changes = Object.fromEntries(
      Object.entries(patch).filter(([key]) => !FROM_OPENING.includes(key as FromOpening)),
    );
    const done = this.store.update(id, debt.opening_transaction_id === null ? patch : changes);
    if (!done.ok) return done;
    this.written();
    return { ok: true, data: this.get(id) as DebtRow };
  }

  close(id: number): Result<DebtRow> {
    const debt = this.get(id);
    if (!debt) return failed(errorNotFound(id));
    if (debt.status === 'closed') return failed(errorDebtClosed);
    this.store.setClosed(id, { closed_on: localDate(this.now()), to_repay: debt.repaid });
    this.written();
    return { ok: true, data: this.get(id) as DebtRow };
  }

  reopen(id: number): Result<DebtRow> {
    const debt = this.get(id);
    if (!debt) return failed(errorNotFound(id));
    if (debt.status !== 'closed') return failed(errorDebtOpen);
    if (!this.store.get(id)?.closed_on) return failed(errorDebtRepaid);
    this.store.setClosed(id, { closed_on: null });
    this.written();
    return { ok: true, data: this.get(id) as DebtRow };
  }

  private readonly writtenListeners: (() => void)[] = [];

  onWritten(listener: () => void): void {
    this.writtenListeners.push(listener);
  }

  written(): void {
    for (const listener of this.writtenListeners) listener();
  }

  openRests(): OpenDebt[] {
    return this.rows().flatMap((row) =>
      row.status === 'closed' || row.opening_transaction_id === null || round2(row.to_repay - row.repaid) <= 0
        ? []
        : [{ id: row.id, direction: row.direction, currency: row.currency, rest: round2(row.to_repay - row.repaid) }],
    );
  }

  owedOn(day: string, currency: string): number {
    const ledger = this.ledger();
    const rates = this.rates.storedRates(ledger.length > READ_RATES_PER_PAIR_ABOVE_RECORDS);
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

  ledger(): DebtLedger[] {
    const records = this.storedRecords();
    const byDebt = new Map<number, RecordRow[]>();
    for (const record of records) byDebt.set(record.debt_id, [...(byDebt.get(record.debt_id) ?? []), record]);
    const rates = this.rates.storedRates(records.length > READ_RATES_PER_PAIR_ABOVE_RECORDS);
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

  private readonly deletingListeners: ((ids: number[]) => void)[] = [];

  onDeleting(listener: (ids: number[]) => void): void {
    this.deletingListeners.push(listener);
  }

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

  removeOpened(id: number): void {
    this.store.delete(id);
    this.written();
  }

  private descriptions: (ids: number[]) => Map<number, string | null> = () => new Map();

  setTransactionsSource(read: (ids: number[]) => Map<number, string | null>): void {
    this.descriptions = read;
  }

  records(id: number): DebtRecordLine[] {
    const debt = this.get(id);
    if (!debt) return [];
    const rows = this.storedRecords(id);
    const rates = this.rates.storedRates(rows.length > READ_RATES_PER_PAIR_ABOVE_RECORDS);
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

  private storedRecords(debtId?: number): RecordRow[] {
    return this.recordRows.export({
      selection: debtId === undefined ? {} : { filter: { debt_id: debtId } },
      sort: [
        { column: 'date', order: 'asc' },
        { column: 'id', order: 'asc' },
      ],
    });
  }

  list(options: DebtListOptions = {}): ListResult<DebtRow> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? DEFAULT_PAGE_SIZE);
    const sortBy = options.sortBy ?? 'name';
    if (!SORTABLE.includes(sortBy)) throw new Error(errorSortColumn(String(sortBy), SORTABLE));
    const sign = options.sortOrder === 'desc' ? -1 : 1;
    const term = options.search?.trim().toLowerCase() ?? '';
    const rows = this.rows()
      .filter((row) => !options.direction?.length || options.direction.includes(row.direction))
      .filter((row) => !options.status?.length || options.status.includes(row.status))
      .filter((row) => options.no_opening === undefined || options.no_opening === (row.opening_transaction_id === null))
      .filter((row) => !term || row.name.toLowerCase().includes(term))
      .sort((a, b) => compareNullsLast(a[sortBy], b[sortBy], sign) || NAME_ORDER.compare(a.name, b.name));
    return {
      items: rows.slice((page - 1) * size, page * size),
      total: rows.length,
      totalPages: Math.ceil(rows.length / size),
      page,
      size,
    };
  }

  get(id: number): DebtRow | undefined {
    return this.rows().find((row) => row.id === id);
  }

  private rows(): DebtRow[] {
    const today = localDate(this.now());
    const records = this.storedRecords();
    const byDebt = new Map<number, RecordRow[]>();
    for (const record of records) byDebt.set(record.debt_id, [...(byDebt.get(record.debt_id) ?? []), record]);
    const rates = this.rates.storedRates(records.length > READ_RATES_PER_PAIR_ABOVE_RECORDS);
    return this.store
      .all()
      .map((debt) => rowOf(debt, byDebt.get(debt.id) ?? [], rates, today))
      .sort((a, b) => NAME_ORDER.compare(a.name, b.name));
  }
}

function compareNullsLast(a: string | number | null, b: string | number | null, sign: number): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return sign * (a - b);
  return sign * NAME_ORDER.compare(String(a), String(b));
}

function failed<T>(message: string): Result<T> {
  return { ok: false, issues: [{ message }] };
}

const READ_RATES_PER_PAIR_ABOVE_RECORDS = 50;

const withoutNegativeZero = (value: number) => value || 0;

const round2 = (amount: number) => withoutNegativeZero(Math.round(amount * 100) / 100);

function inDebtCurrency(record: RecordRow, currency: string, rates: RateLookup): number | null {
  const found = rates.rate(record.original_currency, currency, record.date);
  return found ? round2(record.original_amount * found.rate) : null;
}

function rowOf(debt: DebtDto, records: RecordRow[], rates: RateLookup, today: string): DebtRow {
  const opening = records.find((record) => record.kind === 'opening') ?? null;
  const currency = opening?.original_currency ?? debt.currency;
  let repaid = 0;
  let repaidInFullOn: string | null = null;
  for (const record of records) {
    if (record.kind !== 'repayment') continue;
    repaid = round2(repaid + (inDebtCurrency(record, currency, rates) ?? 0));
    if (repaidInFullOn === null && repaid >= round2(debt.to_repay)) repaidInFullOn = record.date;
  }
  const closedOn = debt.closed_on ?? repaidInFullOn;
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
