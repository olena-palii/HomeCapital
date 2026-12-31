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
import { origins, statementOperations } from '@db';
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
import type { BatchDeleteResult, FieldsOf, FilterDtoOf, Issue, Result, TableSelection, Transact } from './core';
import { errorPeriodOrder } from './statements';
import type { StatementService, StatementWithCounts } from './statements';
import type { TransactionService } from './transactions';
import { ACCOUNT_LABEL } from './accounts';
import type { AccountService } from './accounts';
import type { StatementImportTableDto, StatementImportTableInsert } from './statements';

export type StatementImportViewRow = (typeof statementImportsView)['$inferSelect'];

export type StatementImportRow = StatementImportViewRow & { account: string | null };

export type StatementImportDetails = StatementImportRow & {
  statements: (StatementWithCounts & { account: string })[];
};

export type CoveredAccount = { account_id: number; period_from: string; period_to: string };

export type StatementImportFilters = {
  import_id?: number[];
  period?: { from: string; to: string };
  account_id?: number[];
  transaction_id?: number[];
  empty?: boolean;
  synced?: boolean;
};

type StatementImportList = ImportService<StatementImportViewRow, never, Fields>['list'];
export type StatementImportListOptions = NonNullable<Parameters<StatementImportList>[0]> & StatementImportFilters;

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

export type StatementImportColumn = (typeof EXPORT_COLUMNS)[number];

export type StatementImportRelation = Relation & { operation: StatementOperation };

function localDateTime(seconds: number): string {
  const d = new Date(seconds * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${localDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type UndoCounts = { created: number; undone: number; kept: number; records: Relation[] };

type UndoPlan = {
  counts: Omit<UndoCounts, 'records'>;
  deleted: number[];
  values: Map<number, Record<string, unknown>>;
};

const FLOAT_EPSILON = 1e-9;

function stillHoldsWritten(value: unknown, written: unknown): boolean {
  if (typeof value === 'number' && typeof written === 'number') return Math.abs(value - written) <= FLOAT_EPSILON;
  return (value ?? null) === (written ?? null);
}

export const errorCoverageOfSync = 'The period and accounts of a bank sync cannot be changed';
export const errorNoAccount = 'A statement covers at least one account';
export const errorLockedAccount = 'An account the file has rows of cannot be removed';
export const errorAccountTwice = 'An account can be given once';
export const errorAccountOfStatement = 'Account must be of the institution of the statement';
export const errorPeriodCreated = 'Period must include every transaction the statement created';

const accountIssue = (accountId: number, message: string): Issue => ({ field: `accounts.${accountId}`, message });

export const errorUndo = (reason: string) => `The statements cannot be deleted: ${reason}`;

const NO_MATCH_IDS = [0];

const WRITE_COUNTS = ['created', 'updated', 'changed'] as const;

const ORIGINS_OF_FILES = origins.filter((origin) => origin !== 'fetched');

const fields = (now: () => Date) =>
  ({
    file_name: new StringField('file_name'),
    institution_id: new RecordIdField('institution_id'),
    period_from: new DateField('period_from', now),
    period_to: new DateField('period_to', now),
  }) as const satisfies Partial<FieldsOf<StatementImportViewRow>>;

type Fields = ReturnType<typeof fields>;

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
    this.table.delete(stored.map((row) => row.id));
    return { deleted: stored, blocked: [] };
  }

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }
}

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

  override list(options: StatementImportListOptions = {}): ListResult<StatementImportRow> {
    const result = super.list(options);
    return { ...result, items: this.withAccount(result.items) };
  }

  override get(id: number): StatementImportDetails | null {
    const [row] = this.withAccount(this.repository.find({ id }));
    if (!row) return null;
    const labels = this.accounts.labelsBy(ACCOUNT_LABEL);
    const statements = this.statements
      .statementsOf(id)
      .map((statement) => ({ ...statement, account: labels.get(statement.account_id) ?? '' }));
    return { ...row, statements };
  }

  updateCoverage(importId: number, accounts: CoveredAccount[]): Result<StatementImportDetails> {
    const [stored] = this.repository.find({ id: importId });
    if (!stored) return { ok: false, issues: [{ message: errorNotFound(importId) }] };
    if (stored.origin === 'fetched') return { ok: false, issues: [{ message: errorCoverageOfSync }] };
    if (accounts.length === 0) return { ok: false, issues: [{ message: errorNoAccount }] };
    const statements = new Map(this.statements.statementsOf(importId).map((each) => [each.account_id, each]));
    const issues = this.coverageIssues(stored.institution_id, statements, accounts);
    if (issues.length > 0) return { ok: false, issues };
    const kept = new Set(accounts.map((account) => account.account_id));
    this.order.moving(() => {
      this.statements.removeAccounts(
        [...statements.values()].filter((each) => !kept.has(each.account_id)).map((each) => each.id),
      );
      for (const { account_id, period_from: from, period_to: to } of accounts) {
        const statement = statements.get(account_id);
        if (statement) this.statements.setPeriod(statement.id, { from, to });
        else this.statements.addAccount(importId, account_id, { from, to });
      }
    });
    return { ok: true, data: this.get(importId) as StatementImportDetails };
  }

  private coverageIssues(
    institutionId: number,
    statements: Map<number, StatementWithCounts>,
    accounts: CoveredAccount[],
  ): Issue[] {
    const kept = new Set(accounts.map((account) => account.account_id));
    const removed = [...statements.values()]
      .filter((each) => each.locked && !kept.has(each.account_id))
      .map((each) => accountIssue(each.account_id, errorLockedAccount));
    const ofInstitution = new Set(
      this.accounts
        .choices()
        .filter((account) => account.institution_id === institutionId)
        .map((account) => account.id),
    );
    const given = new Set<number>();
    const wrong = accounts.flatMap((account) => {
      const { account_id } = account;
      if (given.has(account_id)) return [accountIssue(account_id, errorAccountTwice)];
      given.add(account_id);
      const statement = statements.get(account_id);
      if (!statement && !ofInstitution.has(account_id)) return [accountIssue(account_id, errorAccountOfStatement)];
      const message = this.periodProblem(account, statement);
      return message === undefined ? [] : [accountIssue(account_id, message)];
    });
    return [...removed, ...wrong];
  }

  private periodProblem(
    { period_from: from, period_to: to }: CoveredAccount,
    statement: StatementWithCounts | undefined,
  ): string | undefined {
    if ([from, to].some((date) => readDate(date, DEFAULT_DATE_FORMAT) !== date))
      return errorFormat('period', `${from} - ${to}`, 'YYYY-MM-DD');
    if (to < from) return errorPeriodOrder;
    const outside =
      statement &&
      this.statements
        .createdBy(statement.id)
        .map((id) => this.transactions.get(id)?.date)
        .some((date) => date !== undefined && (date < from || date > to));
    return outside ? errorPeriodCreated : undefined;
  }

  undoCounts(
    selection: TableSelection<FilterDtoOf<Fields> & StatementImportFilters, StatementImportViewRow>,
  ): UndoCounts {
    const plan = this.undoPlan(this.selectedIds(selection));
    const records = this.transactions.recordCounts(plan.deleted);
    return { ...plan.counts, records };
  }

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
      const message = error instanceof Error ? error.message : String(error);
      log.warn(`Undo of statement imports failed: ${message}`);
      return { ok: false, issues: [{ message: errorUndo(message) }] };
    }
  }

  private undoPlan(ids: number[]): UndoPlan {
    const counts = { created: 0, undone: 0, kept: 0 };
    const writesOfEachImportNewestFirst = [...new Set(ids)]
      .sort((a, b) => b - a)
      .map((id) => this.statements.writesOf(id));
    const deleted = new Set(
      writesOfEachImportNewestFirst.flatMap((writes) =>
        writes.filter((write) => write.operation === 'created').map((write) => write.transaction_id),
      ),
    );
    counts.created = deleted.size;
    const valuesSoFar = new Map<number, Record<string, unknown>>();
    const changed = new Map<number, Set<string>>();
    for (const writes of writesOfEachImportNewestFirst) {
      for (const write of writes) {
        const transactionId = write.transaction_id;
        if (deleted.has(transactionId)) continue;
        if (!valuesSoFar.has(transactionId))
          valuesSoFar.set(transactionId, { ...(this.transactions.get(transactionId) as Record<string, unknown>) });
        const values = valuesSoFar.get(transactionId) as Record<string, unknown>;
        for (const [field, [before, after]] of Object.entries(write.changes ?? {})) {
          if (!stillHoldsWritten(values[field], after)) {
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
      const stored = valuesSoFar.get(transactionId) as Record<string, unknown>;
      values.set(transactionId, Object.fromEntries([...fields].map((field) => [field, stored[field]])));
    }
    return { counts, deleted: [...deleted], values };
  }

  removeEmpty(): void {
    this.repository.delete({ filter: { accounts: 0 } });
  }

  choices(): { id: number; file_name: string; imported_at: number }[] {
    return this.repository
      .export({ selection: {}, sort: this.defaultSort })
      .map(({ id, file_name, imported_at }) => ({ id, file_name, imported_at }));
  }

  override relations(id: number): StatementImportRelation[] {
    const [row] = this.repository.find({ id });
    if (!row) return [];
    return statementOperations
      .filter((operation) => row[operation] > 0)
      .map((operation) => ({ table: 'transactions', operation, count: row[operation], currencies: [] }));
  }

  override export(
    selection: TableSelection<FilterDtoOf<Fields> & StatementImportFilters, StatementImportViewRow>,
    columns: (keyof StatementImportViewRow | StatementImportColumn)[],
  ): Result<string[][]> {
    return super.export(selection, columns as (keyof StatementImportViewRow)[]);
  }

  protected override exportRows(selection: Parameters<StatementImportService['export']>[0]): object[] {
    return this.withAccount(super.exportRows(selection) as StatementImportViewRow[]);
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'imported_at') return (row) => localDateTime(row.imported_at as number);
    if (column === 'institution') return (row) => String(row.institution_name);
    if (column === 'accounts') return (row) => (row.account as string | null) ?? String(row.accounts);
    return super.formatField(column);
  }

  protected override toRepoFilter(
    filter: FilterDtoOf<Fields> & StatementImportFilters,
  ): FilterOptions<StatementImportViewRow> {
    const {
      period,
      import_id: importIds,
      account_id: accountIds,
      transaction_id: transactionIds,
      empty,
      synced,
      ...own
    } = filter ?? {};
    const options = super.toRepoFilter(own);
    const ranges = [...(options.ranges ?? [])];
    if (period) ranges.push({ column: 'period_from', lte: period.to }, { column: 'period_to', gte: period.from });
    const oneOf = [...(options.oneOf ?? [])];
    if (importIds?.length) oneOf.push({ column: 'id', values: importIds });
    const narrowsByRelated = Boolean(accountIds?.length || transactionIds?.length);
    if (narrowsByRelated) {
      const ids = this.statements.importIdsOf({ accountIds, transactionIds });
      oneOf.push({ column: 'id', values: ids.length > 0 ? ids : NO_MATCH_IDS });
    }
    if (synced === false) oneOf.push({ column: 'origin', values: ORIGINS_OF_FILES });
    const filled = WRITE_COUNTS.map((column) => ({ ranges: [{ column, gte: 1 }] }));
    const anyOf = empty === false ? [...(options.anyOf ?? []), filled] : options.anyOf;
    const emptyOnly = empty === true ? Object.fromEntries(WRITE_COUNTS.map((column) => [column, 0])) : {};
    const syncedOnly = synced === true ? { origin: 'fetched' as const } : {};
    return {
      ...options,
      filter: { ...options.filter, ...emptyOnly, ...syncedOnly },
      anyOf,
      ranges: ranges.length > 0 ? ranges : undefined,
      oneOf: oneOf.length > 0 ? oneOf : undefined,
    };
  }

  private withAccount<R extends StatementImportViewRow>(rows: R[]): (R & { account: string | null })[] {
    const labels = this.accounts.labelsBy(ACCOUNT_LABEL);
    return rows.map((row) => ({
      ...row,
      account: row.one_account_id === null ? null : (labels.get(row.one_account_id) ?? null),
    }));
  }
}
