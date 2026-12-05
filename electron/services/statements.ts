import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { Origin, Repository, SortSpec, statements } from '@db';
import { DateField, ImportService, StringField } from './core';
import type {
  DuplicatePolicy,
  FieldsOf,
  ImportOptions,
  ImportResult,
  Issue,
  FilterDtoOf,
  Result,
  ServiceDescription,
  TableSelection,
  WriteCounts,
} from './core';
import {
  AccountIdCellField,
  accountColumnFormatter,
  accountOfCell,
  withAccountIdCells,
  withoutAddedColumns,
} from './record-accounts';
import type { AccountColumn } from './record-accounts';
import type { AccountService } from './accounts';

export type StatementDto = InferSelectModel<typeof statements>;
export type StatementInsert = InferInsertModel<typeof statements>;

/** A period of a statement: both days as `YYYY-MM-DD`. */
export type StatementPeriod = { from: string; to: string };

const fields = (now: () => Date) =>
  ({
    account_id: new AccountIdCellField(),
    file_name: new StringField('file_name'),
    period_from: new DateField('period_from', now),
    period_to: new DateField('period_to', now),
  }) as const satisfies FieldsOf<StatementDto>;

type Fields = ReturnType<typeof fields>;

/** The columns of a file that name the account of a statement, as Balances writes them. */
const ACCOUNT_FILE_COLUMNS: readonly AccountColumn[] = ['institution', 'account_type', 'account', 'last_four'];

/** Columns `export` accepts, in file order. */
const EXPORT_COLUMNS = [...ACCOUNT_FILE_COLUMNS, 'file_name', 'period_from', 'period_to'];

/** Why a period ends before it starts. */
export const errorPeriodOrder = 'Statement To must not be before Statement From';

/**
 * Statements: the periods of accounts that were imported. Written only by a statement import of transactions and
 * by the import of all data; no transaction points at one.
 */
export class StatementService extends ImportService<StatementDto, StatementInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: (keyof StatementDto)[] = ['file_name'];
  protected defaultSort: SortSpec<StatementDto>[] = [{ column: 'id', order: 'asc' }];

  protected get batchFields(): string[] {
    return [];
  }

  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  constructor(
    repository: Repository<StatementDto, StatementInsert>,
    private readonly accounts: AccountService,
    now?: () => Date,
  ) {
    super(repository, now);
    this.fields = fields(this.now);
  }

  /**
   * Adds a statement of an account, unless one of that account already covers the whole period.
   * @param accountId - the account.
   * @param period - the period of the statement.
   * @param fileName - the name of the imported file.
   */
  record(accountId: number, period: StatementPeriod, fileName: string): void {
    const covered = this.repository
      .find({ account_id: accountId })
      .some((statement) => statement.period_from <= period.from && statement.period_to >= period.to);
    if (covered) return;
    this.repository.insert([
      {
        account_id: accountId,
        file_name: fileName,
        period_from: period.from,
        period_to: period.to,
        origin: 'imported',
      },
    ]);
  }

  /** What callers may send: a file names the account as Balances does. */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return {
      ...description,
      importFields: {
        required: required.filter((field) => field !== 'account_id'),
        optional: [...ACCOUNT_FILE_COLUMNS, ...optional],
      },
    };
  }

  /** The account of a row is found, and its period does not end before it starts. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const account = accountOfCell(row.account_id, (id) => this.accounts.get(id));
    const issues = account.ok ? [] : account.issues;
    if (typeof row.period_from === 'string' && typeof row.period_to === 'string' && row.period_to < row.period_from)
      issues.push({ field: 'period_to', message: errorPeriodOrder });
    return issues;
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return { ...row, account_id: Number(row.account_id) };
  }

  /** A file names the account of a statement as Balances does. */
  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = []] = data;
    const file = withAccountIdCells(data, opts.columns, this.accounts);
    return withoutAddedColumns(super.importRows(file.data, { ...opts, columns: file.columns }), header.length, 1);
  }

  /** A statement equal to a stored one in every value is a duplicate. */
  protected override write(
    rows: StatementInsert[],
    onDuplicate: DuplicatePolicy,
  ): WriteCounts<StatementDto, StatementInsert> {
    void onDuplicate;
    const keyOf = (row: StatementInsert | StatementDto) =>
      JSON.stringify([row.account_id, row.file_name, row.period_from, row.period_to]);
    const seen = new Set(this.repository.find({}).map(keyOf));
    const fresh: StatementInsert[] = [];
    const duplicates: StatementInsert[] = [];
    for (const row of rows) {
      if (seen.has(keyOf(row))) duplicates.push(row);
      else {
        seen.add(keyOf(row));
        fresh.push(row);
      }
    }
    const { inserted } = this.repository.insert(fresh);
    return { imported: inserted.length, updated: 0, duplicates, rows: inserted };
  }

  /**
   * Exports the selected statements; a file names the account as Balances does.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds` and sort.
   * @param columns - ordered columns of `describe().exportColumns`.
   */
  override export(
    selection: TableSelection<FilterDtoOf<Fields>, StatementDto>,
    columns: (keyof StatementDto | AccountColumn)[],
  ): Result<string[][]> {
    return super.export(selection, columns as (keyof StatementDto)[]);
  }

  /** The columns of an export file that name the account of a statement. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!ACCOUNT_FILE_COLUMNS.includes(column as AccountColumn)) return super.formatField(column);
    return accountColumnFormatter(column as AccountColumn, this.accounts);
  }
}
