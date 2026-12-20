import type {
  DeleteResult,
  ExportOptions,
  FilterOptions,
  InsertResult,
  ListOptions,
  ListResult,
  ReadRepository,
  Relation,
  Repository,
  Selection,
  SortSpec,
  SumOptions,
  SumRow,
  Totals,
  UpdateResult,
  UpsertResult,
  StatementOperation,
  TransactionOrder,
  statementImportsView,
} from '@db';
import { statementOperations } from '@db';
import {
  DEFAULT_DATE_FORMAT,
  DateField,
  ImportService,
  RecordIdField,
  StringField,
  errorFormat,
  errorNotFound,
  inTransaction,
  localDate,
  readDate,
} from './core';
import { log } from '@logger';
import type { BatchDeleteResult, FieldsOf, FilterDtoOf, Result, TableSelection, Transact } from './core';
import { errorPeriodOrder } from './statements';
import type { StatementPeriod, StatementService, StatementWithCounts } from './statements';
import type { TransactionService } from './transactions';
import { ACCOUNT_LABEL } from './accounts';
import type { AccountService } from './accounts';
import type { StatementImportTableDto, StatementImportTableInsert } from './statements';

/** A statement import as the view lists it. */
export type StatementImportViewRow = (typeof statementImportsView)['$inferSelect'];

/** A listed statement import: the label of the account of a file with one account; null with several. */
export type StatementImportRow = StatementImportViewRow & { account: string | null };

/** A statement import with its statements, each with its account, period, and counts. */
export type StatementImportDetails = StatementImportRow & {
  statements: (StatementWithCounts & { account: string })[];
};

/** Filters of statement imports besides those of their fields. */
export type StatementImportFilters = {
  /** Only these imports; set only by the link of a covered stretch of Balance Check. */
  import_id?: number[];
  /** Imports whose period has a day in the range: the year of the header. */
  period?: { from: string; to: string };
  /** Imports with a statement of any of these accounts; set only by a link of Related Records. */
  account_id?: number[];
  /** Imports that wrote any of these transactions; set only by a link of Related Records. */
  transaction_id?: number[];
};

type StatementImportList = ImportService<StatementImportViewRow, never, Fields>['list'];
/** What `StatementImportService.list` takes: filters, search, sort, and pagination. */
export type StatementImportListOptions = NonNullable<Parameters<StatementImportList>[0]> & StatementImportFilters;

/** Columns `export` accepts: those of the page, in its order. */
const EXPORT_COLUMNS = [
  'imported_at',
  'file_name',
  'institution',
  'accounts',
  'period_from',
  'period_to',
  'created',
  'updated',
  'changed',
] as const;

/** A column of the export of statement imports. */
export type StatementImportColumn = (typeof EXPORT_COLUMNS)[number];

/** What a statement import did, per operation: its transactions written that way. */
export type StatementImportRelation = Relation & { operation: StatementOperation };

/**
 * A time as export writes it: the local `YYYY-MM-DD HH:mm`.
 * @param seconds - seconds since the epoch.
 */
function localDateTime(seconds: number): string {
  const d = new Date(seconds * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${localDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * What deleting statement imports does: the transactions deleted, the fields that go back or stay, and the records
 * made of the deleted transactions that go with them, per table.
 */
export type UndoCounts = { created: number; undone: number; kept: number; records: Relation[] };

/** What the undo of imports writes: the transactions it deletes and the values it writes back. */
type UndoPlan = {
  counts: Omit<UndoCounts, 'records'>;
  deleted: number[];
  values: Map<number, Record<string, unknown>>;
};

/**
 * Whether a field still holds the value an import wrote.
 * @param value - the value of the field now.
 * @param written - the value the import wrote.
 */
function holds(value: unknown, written: unknown): boolean {
  if (typeof value === 'number' && typeof written === 'number') return Math.abs(value - written) <= 1e-9;
  return (value ?? null) === (written ?? null);
}

/** Why a period leaves out a transaction its statement created. */
export const errorPeriodCreated = 'Period must include every transaction the statement created';

/** Why the undo of imports wrote nothing. */
export const errorUndo = (reason: string) => `The statements cannot be deleted: ${reason}`;

/** An id no statement import has: a filter that matches nothing. */
const NO_IDS = [0];

const fields = (now: () => Date) =>
  ({
    file_name: new StringField('file_name'),
    institution_id: new RecordIdField('institution_id'),
    period_from: new DateField('period_from', now),
    period_to: new DateField('period_to', now),
  }) as const satisfies Partial<FieldsOf<StatementImportViewRow>>;

type Fields = ReturnType<typeof fields>;

/**
 * Statement imports: read from their view, deleted from their table with their statements and what they wrote.
 * Nothing else writes through it: an import is stored only by the statement import of transactions.
 */
export class StatementImportStore implements Repository<StatementImportViewRow, never> {
  readonly name = 'statement_imports';
  readonly columns: readonly (keyof StatementImportViewRow)[];

  constructor(
    private readonly table: Repository<StatementImportTableDto, StatementImportTableInsert>,
    private readonly view: ReadRepository<StatementImportViewRow>,
  ) {
    this.columns = view.columns;
  }

  find(filter: Partial<StatementImportViewRow>): StatementImportViewRow[] {
    return this.view.find(filter);
  }

  list(options: ListOptions<StatementImportViewRow>, total?: number): ListResult<StatementImportViewRow> {
    return this.view.list(options, total);
  }

  export(options: ExportOptions<StatementImportViewRow>): StatementImportViewRow[] {
    return this.view.export(options);
  }

  sum<K extends keyof StatementImportViewRow>(
    options: SumOptions<StatementImportViewRow, K>,
  ): SumRow<StatementImportViewRow, K>[] {
    return this.view.sum(options);
  }

  totals(options: FilterOptions<StatementImportViewRow> & { column: keyof StatementImportViewRow }): Totals {
    return this.view.totals(options);
  }

  filled(options: FilterOptions<StatementImportViewRow>): (keyof StatementImportViewRow)[] {
    return this.view.filled(options);
  }

  min<K extends keyof StatementImportViewRow>(column: K): StatementImportViewRow[K] | null {
    return this.view.min(column);
  }

  max<K extends keyof StatementImportViewRow>(column: K): StatementImportViewRow[K] | null {
    return this.view.max(column);
  }

  years(column: keyof StatementImportViewRow): number[] {
    return this.view.years(column);
  }

  distinct<K extends keyof StatementImportViewRow>(
    columns: readonly K[],
    options?: FilterOptions<StatementImportViewRow>,
  ): Pick<StatementImportViewRow, K>[] {
    return this.view.distinct(columns, options);
  }

  insert(): InsertResult<StatementImportViewRow, never> {
    throw new Error('Statement imports are stored only by the statement import of transactions');
  }

  insertNew(): StatementImportViewRow[] {
    return this.insert().inserted;
  }

  upsert(): UpsertResult<StatementImportViewRow, never> {
    throw new Error('Statement imports cannot be upserted');
  }

  replace(): void {
    throw new Error('Statement imports cannot be replaced');
  }

  update(): UpdateResult<StatementImportViewRow> {
    throw new Error('Statement imports are not edited');
  }

  delete(selection: Selection<StatementImportViewRow>): DeleteResult<StatementImportViewRow> {
    const stored = this.view.export({ selection, sort: [] });
    // The statements and what they wrote go with their import.
    this.table.delete(stored.map((row) => row.id));
    return { deleted: stored, blocked: [] };
  }

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }
}

/**
 * Statement imports: each file imported into transactions, with its statements and the counts of the transactions
 * it created, updated, and changed. An import comes only from `TransactionService.importStatement`.
 */
export class StatementImportService extends ImportService<StatementImportViewRow, never, Fields> {
  protected fields: Fields;
  protected searchColumns: (keyof StatementImportViewRow)[] = ['file_name'];
  protected defaultSort: SortSpec<StatementImportViewRow>[] = [{ column: 'id', order: 'desc' }];

  protected get batchFields(): string[] {
    return [];
  }

  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  constructor(
    store: StatementImportStore,
    private readonly accounts: AccountService,
    private readonly statements: StatementService,
    private readonly transactions: TransactionService,
    private readonly transact: Transact,
    private readonly order: TransactionOrder,
    now?: () => Date,
  ) {
    super(store, now);
    this.fields = fields(this.now);
  }

  /** Lists statement imports, newest first by default; each names the account of a file with one account. */
  override list(options: StatementImportListOptions = {}): ListResult<StatementImportRow> {
    const result = super.list(options);
    return { ...result, items: this.withAccount(result.items) };
  }

  /**
   * A statement import with its statements.
   * @param id - the statement import.
   * @returns the import, or null for an unknown id.
   */
  override get(id: number): StatementImportDetails | null {
    const [row] = this.withAccount(this.repository.find({ id }));
    if (!row) return null;
    const labels = this.accounts.labelsBy(ACCOUNT_LABEL);
    const statements = this.statements
      .statementsOf(id)
      .map((statement) => ({ ...statement, account: labels.get(statement.account_id) ?? '' }));
    return { ...row, statements };
  }

  /**
   * Changes the period of one statement. It must not end before it starts, and must hold every transaction the
   * statement created; one it only updated or changed does not hold it. The order of transactions is worked out again,
   * as the start of the period orders the transactions the statement created.
   * @param statementId - the statement.
   * @param period - the new period, both days as `YYYY-MM-DD`.
   * @returns the import of the statement, or the issue that rejected the period.
   */
  updatePeriod(statementId: number, period: StatementPeriod): Result<StatementImportDetails> {
    const statement = this.statements.get(statementId);
    if (!statement) return { ok: false, issues: [{ message: errorNotFound(statementId) }] };
    const dates = [period.from, period.to];
    if (dates.some((date) => readDate(date, DEFAULT_DATE_FORMAT) !== date))
      return {
        ok: false,
        issues: [{ field: 'period', message: errorFormat('period', dates.join(' - '), 'YYYY-MM-DD') }],
      };
    if (period.to < period.from) return { ok: false, issues: [{ field: 'period', message: errorPeriodOrder }] };
    const outside = this.statements
      .createdBy(statementId)
      .map((id) => this.transactions.get(id)?.date)
      .some((date) => date !== undefined && (date < period.from || date > period.to));
    if (outside) return { ok: false, issues: [{ field: 'period', message: errorPeriodCreated }] };
    this.order.moving(() => this.statements.setPeriod(statementId, period));
    return { ok: true, data: this.get(statement.import_id) as StatementImportDetails };
  }

  /**
   * What deleting the selected imports would do. Writes nothing.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   */
  undoCounts(
    selection: TableSelection<FilterDtoOf<Fields> & StatementImportFilters, StatementImportViewRow>,
  ): UndoCounts {
    const plan = this.undoPlan(this.selectedIds(selection));
    const records = this.transactions.recordCounts(plan.deleted);
    return { ...plan.counts, records };
  }

  /**
   * Undoes the selected imports, newest first, and deletes them with their statements, in one transaction. A
   * transaction an import created is deleted; a field it wrote goes back to the value before when it still holds the
   * value the import wrote, and stays otherwise. The order of transactions is worked out again once, at the end.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns the imports deleted, the transactions deleted, and the fields that went back or stayed.
   */
  override batchDelete(
    selection: TableSelection<FilterDtoOf<Fields> & StatementImportFilters, StatementImportViewRow>,
  ): Result<UndoCounts & BatchDeleteResult<StatementImportViewRow>> {
    const ids = this.selectedIds(selection);
    try {
      return inTransaction(this.transact, () =>
        this.order.moving(() => {
          const plan = this.undoPlan(ids);
          const records = this.transactions.recordCounts(plan.deleted);
          this.transactions.revert(plan.values);
          if (plan.deleted.length > 0) {
            const removed = this.transactions.batchDelete(plan.deleted);
            if (!removed.ok) throw new Error(removed.issues.map((issue) => issue.message).join('; '));
          }
          const { deleted } = this.repository.delete(ids);
          return { ok: true, data: { ...plan.counts, records, deleted: deleted.length, failed: 0, errors: [] } };
        }),
      );
    } catch (error) {
      // A value that goes back may not fit the values another import left, such as a currency without its amount.
      const message = error instanceof Error ? error.message : String(error);
      log.warn(`Undo of statement imports failed: ${message}`);
      return { ok: false, issues: [{ message: errorUndo(message) }] };
    }
  }

  /**
   * What undoing imports writes, worked out on the values of their transactions without writing them.
   * @param ids - the statement imports.
   */
  private undoPlan(ids: number[]): UndoPlan {
    const counts = { created: 0, undone: 0, kept: 0 };
    // Each import once, newest first, with what it wrote.
    const imports = [...new Set(ids)].sort((a, b) => b - a).map((id) => this.statements.writesOf(id));
    // A transaction one of them created is deleted: what any of them wrote on it neither goes back nor stays.
    const deleted = new Set(
      imports.flatMap((writes) =>
        writes.filter((write) => write.operation === 'created').map((write) => write.transaction_id),
      ),
    );
    counts.created = deleted.size;
    /** The values of each transaction as the undo leaves them so far. */
    const current = new Map<number, Record<string, unknown>>();
    const changed = new Map<number, Set<string>>();
    for (const writes of imports) {
      for (const write of writes) {
        const transactionId = write.transaction_id;
        if (deleted.has(transactionId)) continue;
        if (!current.has(transactionId))
          current.set(transactionId, { ...(this.transactions.get(transactionId) as Record<string, unknown>) });
        const values = current.get(transactionId) as Record<string, unknown>;
        for (const [field, [before, after]] of Object.entries(write.changes ?? {})) {
          if (!holds(values[field], after)) {
            counts.kept += 1;
            continue;
          }
          values[field] = before;
          changed.set(transactionId, (changed.get(transactionId) ?? new Set()).add(field));
          counts.undone += 1;
        }
      }
    }
    const values = new Map<number, Record<string, unknown>>();
    for (const [transactionId, fields] of changed) {
      const stored = current.get(transactionId) as Record<string, unknown>;
      values.set(transactionId, Object.fromEntries([...fields].map((field) => [field, stored[field]])));
    }
    return { counts, deleted: [...deleted], values };
  }

  /** Deletes the imports left without statements, as plain rows: their accounts and transactions are gone. */
  removeEmpty(): void {
    this.repository.delete({ filter: { accounts: 0 } });
  }

  /**
   * The statement imports for the filter of Transactions, newest first.
   * @returns each import with its file name and time.
   */
  choices(): { id: number; file_name: string; imported_at: number }[] {
    return this.repository
      .export({ selection: {}, sort: this.defaultSort })
      .map(({ id, file_name, imported_at }) => ({ id, file_name, imported_at }));
  }

  /**
   * The transactions an import wrote: an entry per operation that has any, with its count.
   * @param id - the statement import.
   */
  override relations(id: number): StatementImportRelation[] {
    const [row] = this.repository.find({ id });
    if (!row) return [];
    return statementOperations
      .filter((operation) => row[operation] > 0)
      .map((operation) => ({ table: 'transactions', operation, count: row[operation], currencies: [] }));
  }

  /**
   * Exports the selected statement imports with the columns of the page.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds` and sort.
   * @param columns - ordered columns of `describe().exportColumns`.
   */
  override export(
    selection: TableSelection<FilterDtoOf<Fields> & StatementImportFilters, StatementImportViewRow>,
    columns: (keyof StatementImportViewRow | StatementImportColumn)[],
  ): Result<string[][]> {
    return super.export(selection, columns as (keyof StatementImportViewRow)[]);
  }

  /** Export rows name the account of a file with one account. */
  protected override exportRows(selection: Parameters<StatementImportService['export']>[0]): object[] {
    return this.withAccount(super.exportRows(selection) as StatementImportViewRow[]);
  }

  /** The time of an import, its institution, and its account or the count of its accounts. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'imported_at') return (row) => localDateTime(row.imported_at as number);
    if (column === 'institution') return (row) => String(row.institution_name);
    if (column === 'accounts') return (row) => (row.account as string | null) ?? String(row.accounts);
    return super.formatField(column);
  }

  /**
   * The period filter keeps imports whose period has a day in the range; the account and transaction filters keep
   * the imports with a statement of those accounts, or that wrote those transactions.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(
    filter: FilterDtoOf<Fields> & StatementImportFilters,
  ): FilterOptions<StatementImportViewRow> {
    const {
      period,
      import_id: importIds,
      account_id: accountIds,
      transaction_id: transactionIds,
      ...own
    } = filter ?? {};
    const options = super.toRepoFilter(own);
    const ranges = [...(options.ranges ?? [])];
    if (period) ranges.push({ column: 'period_from', lte: period.to }, { column: 'period_to', gte: period.from });
    const oneOf = [...(options.oneOf ?? [])];
    if (importIds?.length) oneOf.push({ column: 'id', values: importIds });
    // An empty list filters nothing, as on Transactions.
    if (accountIds?.length || transactionIds?.length) {
      const ids = this.statements.importIdsOf({ accountIds, transactionIds });
      oneOf.push({ column: 'id', values: ids.length > 0 ? ids : NO_IDS });
    }
    return { ...options, ranges: ranges.length > 0 ? ranges : undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
  }

  /**
   * Adds the label of the account of a file with one account.
   * @param rows - statement imports as the view lists them.
   */
  private withAccount<R extends StatementImportViewRow>(rows: R[]): (R & { account: string | null })[] {
    const labels = this.accounts.labelsBy(ACCOUNT_LABEL);
    return rows.map((row) => ({
      ...row,
      account: row.one_account_id === null ? null : (labels.get(row.one_account_id) ?? null),
    }));
  }
}
