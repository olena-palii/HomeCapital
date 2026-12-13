import type { Relation, Repository } from '@db';

export type { Relation };
import type { FilterOptions, ListResult, OneOfSpec, Origin, RangeSpec, Selection, SortSpec } from '@db';
import { z } from 'zod';
import pluralize from 'pluralize';
import { log } from '@logger';
import { DateField, NumberField, StringField } from './fields';
import { ForeignFields } from './foreign-fields';
import type { CreateInputOf, Field, FilterDtoOf, LabelsOf } from './fields';
import {
  errorBatchFieldNotSupported,
  errorBatchUpdateNotSupported,
  errorDuplicate,
  errorDuplicateExportColumn,
  errorExportColumnsRequired,
  errorNotFound,
  errorReferenced,
  errorRequired,
  errorSortColumn,
  errorUnknownExportColumn,
} from './errors';
import type { Issue, Result } from './errors';
import { DEFAULT_FORMATS, guessDateFormat, guessNumberFormat, localDate } from './formats';
import type { Formats, NumberFormat } from './formats';

export type SortOrder = 'asc' | 'desc';
export type DuplicatePolicy = 'skip' | 'overwrite';

export interface SortDto<TRow> {
  sortBy?: keyof TRow;
  sortOrder?: SortOrder;
}

export type TableSelection<TFilter, TRow> = number[] | (TFilter & SortDto<TRow> & { excludeIds?: number[] });

export type ListOptions<TFilter, TRow> = TFilter &
  SortDto<TRow> & {
    page?: number;
    size?: number;
  };

export interface ImportResult {
  imported: number;
  updated: number;
  duplicates: number;
  /** The file's header, then each row skipped as a duplicate with its cells as in the file, in file order; empty when none. */
  duplicateRows: string[][];
  failed: number;
  /** The file's header plus an `Error` column, then each failed row with its reason, in file order; empty when none. */
  failedRows: string[][];
  /** Date format the file was read with. */
  dateFormat: string;
  /** Number format the file was read with. */
  numberFormat: NumberFormat;
  /** Rows import added to the services `ForeignIdField`s point at, by column (e.g. `{ category: 2 }`). */
  created: Record<string, number>;
  /** Only from a service whose write tells changed rows: stored rows the file gave other values. */
  changed?: number;
  /** With `changed`: the file's header, then each changed row as in the file, in file order; empty when none. */
  changedRows?: string[][];
}

export interface ImportOptions {
  /**
   * File header -> field key, or the import name of the field (`stock` for `stock_id`); a header not listed maps to
   * the field of the same name.
   */
  columns?: Partial<Record<string, string>>;
  /** dayjs format of date cells; default `YYYY-MM-DD`. */
  dateFormat?: string;
  /** Number format of number cells; default `.` decimals without grouping. */
  numberFormat?: NumberFormat;
}

export type Status = { ok: true } | { ok: false; issues: Issue[] };
export type DeleteResult = { deleted: number };
/** Outcome of writing validated import rows. */
/** `duplicates` are the very input rows that were not written. */
export type WriteCounts<TRow, TInsert = unknown> = {
  imported: number;
  updated: number;
  duplicates: TInsert[];
  rows: TRow[];
  /** Given rows written over stored rows they changed; only from a write that tells them, and among `rows`' sources. */
  changed?: TInsert[];
};
export type ServiceDescription = {
  batchFields: string[];
  importFields: { required: string[]; optional: string[] };
  exportColumns: string[];
};
export type BatchDeleteResult<TRow> = { deleted: number; failed: number; errors: { row: TRow; message: string }[] };
/**
 * What a batch update did: the rows it updated, and where a table has refunds linked to originals, the linked
 * refunds whose mirrored values it left as they are.
 */
/**
 * What a batch update did: the records updated, the linked refunds that kept their mirrored values, the records
 * skipped for the currency of their account, and the records made of a transaction that kept the values they take
 * from it.
 */
export type UpdateResult = {
  updated: number;
  following?: number;
  /** The taxes that kept their base, which they take from the record they are linked to. */
  fromRecord?: number;
  otherCurrency?: number;
  locked?: number;
};

/**
 * Marks a validated patch as a manual edit. An empty patch is returned unchanged so it stays a no-op.
 * @param patch - fields the patch changes.
 * @returns the patch with `origin = 'manual'`, or the empty patch.
 */
function manualPatch(patch: Record<string, unknown>): Record<string, unknown> {
  return Object.keys(patch).length > 0 ? { ...patch, origin: 'manual' } : patch;
}

/** Failure of a write that would duplicate a stored row. */
const DUPLICATE: Result<never> = { ok: false, issues: [{ message: errorDuplicate }] };

/**
 * Messages of a failed row, as one cell of the import error table.
 * @param issues - issues of the row.
 * @returns the messages joined with `; `.
 */
function joinMessages(issues: { message: string }[]): string {
  return issues.map((i) => i.message).join('; ');
}

export function zodIssues(err: z.ZodError): Issue[] {
  return err.issues.map((i) => ({
    field: i.path.length > 0 ? i.path.join('.') : undefined,
    message: i.message,
  }));
}

/**
 * Read-only service: list with filter/search/sort/pagination, plus single-row get.
 * Holds the shared filter/sort/format machinery used by every higher tier.
 */
export abstract class ReadService<
  TRow extends { id: number },
  TInsert,
  TFields extends Record<string, Field>,
  TColumn extends keyof TRow = keyof TRow,
> {
  protected abstract fields: TFields;
  protected abstract searchColumns: TColumn[];
  protected abstract defaultSort: SortSpec<TRow>[];

  private _foreignFields?: ForeignFields<TFields>;

  constructor(protected readonly repository: Repository<TRow, TInsert, TColumn>) {}

  /** What the service does with its `ForeignIdField`s; built on first use, since subclasses set `fields` late. */
  protected get foreignFields(): ForeignFields<TFields> {
    return (this._foreignFields ??= new ForeignFields(this.fields));
  }

  /**
   * Fetches a row by id.
   * @param id - row id.
   * @returns the row, or null if not found.
   */
  get(id: number): TRow | null {
    return this.repository.find({ id } as Partial<TRow>)[0] ?? null;
  }

  /**
   * Lists rows with filter, search, sort, and pagination.
   * `page` is 1-based and clamped to `>= 1`; `size` is clamped to `>= 1` (default 20).
   * @param options - filter DTO, sort, and pagination.
   * @returns paginated result with totals.
   */
  list(options: ListOptions<FilterDtoOf<TFields>, TRow> = {}): ListResult<TRow & LabelsOf<TFields>> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? 20);
    const result = this.repository.list({
      ...this.toRepoFilter(options),
      sort: this.toRepoSort(options.sortBy, options.sortOrder),
      page,
      size,
    });
    return { ...result, items: this.foreignFields.addLabels(result.items) };
  }

  /**
   * The columns with a value in at least one row that the filters and the search of `list` match, whatever the
   * page: "Columns with data" shows only them.
   * @param options - filter DTO and search, as `list` takes them.
   * @returns the stored columns, in column order.
   */
  filledColumns(options: ListOptions<FilterDtoOf<TFields>, TRow> = {}): string[] {
    return this.repository.filled(this.toRepoFilter(options)) as string[];
  }

  /**
   * Value of a field of every row, as text, by id (e.g. category names).
   * @param key - field key.
   * @returns the values; empty text for a row with no value.
   */
  labelsBy(key: string): Map<number, string> {
    const rows = this.repository.find({}) as (TRow & Record<string, unknown>)[];
    return new Map(rows.map((row) => [row.id, plainCell(row[key])]));
  }

  /**
   * Compares two values of a field the way this service does (e.g. names regardless of case and number).
   * @param key - field key.
   * @param value - a value of that field.
   * @returns the comparison key; the value itself for a key that is not a field.
   */
  matchKey(key: string, value: unknown): unknown {
    const field = this.fields[key];
    return field ? field.matchKey(value) : value;
  }

  /**
   * Translates a service-level filter DTO into repo `FilterOptions`.
   * @param filter - service filter DTO derived from `fields`.
   * @returns `{ filter, search }` ready for repository calls.
   */
  protected toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    const input: Record<string, unknown> = filter ?? {};
    const repoFilter: Record<string, unknown> = {};

    const ranges: RangeSpec<TRow>[] = [];
    const oneOf: OneOfSpec<TRow>[] = [];

    for (const [key, field] of Object.entries(this.fields)) {
      const contribution = field.toRepoFilter(input[key]);
      if (contribution !== undefined) repoFilter[key] = contribution;
      const range = field.toRepoRange(input, key);
      if (range) ranges.push({ column: key as keyof TRow, ...range });
      const values = field.toRepoOneOf(input[key]);
      if (values) oneOf.push({ column: key as keyof TRow, values });
    }

    const term = typeof input.search === 'string' ? input.search.trim() : '';
    const search = term && this.searchColumns.length > 0 ? { columns: this.searchColumns, term } : undefined;

    return {
      filter: repoFilter as Partial<TRow>,
      ranges: ranges.length > 0 ? ranges : undefined,
      oneOf: oneOf.length > 0 ? oneOf : undefined,
      search,
    };
  }

  /**
   * Builds a sort chain: the chosen column first, followed by default sort.
   * `StringField` columns sort alphanumerically.
   * @param sortBy - primary sort column, or undefined for the default chain.
   * @param sortOrder - direction for the primary column; defaults to `asc`.
   * @param sortable - columns `sortBy` may name; default: the table's columns.
   * @returns ordered sort spec list.
   * @throws Error when `sortBy` is not one of `sortable`; the message lists them.
   */
  protected toRepoSort(
    sortBy?: keyof TRow,
    sortOrder?: SortOrder,
    sortable: readonly PropertyKey[] = this.repository.columns,
  ): SortSpec<TRow>[] {
    if (sortBy && !sortable.includes(sortBy)) throw new Error(errorSortColumn(String(sortBy), sortable.map(String)));
    const chain = sortBy
      ? [
          { column: sortBy, order: sortOrder ?? 'asc' } as SortSpec<TRow>,
          ...this.defaultSort.filter((s) => s.column !== sortBy),
        ]
      : this.defaultSort;
    return chain.map((s) =>
      this.fields[s.column as string] instanceof StringField ? { ...s, alphanumeric: true } : s,
    );
  }
}

/**
 * Adds single-row CRUD and batch write operations on top of `ReadService`.
 * `TSavedElsewhere` is what `create` and `update` return instead of the row when a service writes the record into
 * another table; none by default.
 */
export abstract class CrudService<
  TRow extends { id: number },
  TInsert,
  TFields extends Record<string, Field>,
  TColumn extends keyof TRow = keyof TRow,
  TSavedElsewhere = never,
> extends ReadService<TRow, TInsert, TFields, TColumn> {
  protected get createSchema(): z.ZodObject<z.ZodRawShape> {
    const shape: Record<string, z.ZodType> = {};
    for (const [key, field] of Object.entries(this.fields)) {
      shape[key] = field.schema;
    }
    return z.object(shape);
  }

  protected get updateSchema() {
    return this.createSchema.partial();
  }

  /**
   * Validates input and inserts a single row.
   * @param input - row values matching the schema derived from `fields`.
   * @returns `Result` with the inserted row, or validation/duplicate issues.
   */
  create(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    return this.insertOne(input, 'manual');
  }

  /**
   * Like `create`, but marks the row as imported: for rows another service's import adds on the user's behalf.
   * @param input - row values matching the schema derived from `fields`.
   * @returns `Result` with the inserted row, or validation/duplicate issues.
   */
  createImported(input: CreateInputOf<TFields>): Result<TRow> {
    return this.insertOne(input, 'imported');
  }

  /**
   * Validates input and inserts a single row with the given origin.
   * @param input - row values matching the schema derived from `fields`.
   * @param origin - origin stamped on the row.
   * @returns `Result` with the inserted row, or validation/duplicate issues.
   */
  private insertOne(input: CreateInputOf<TFields>, origin: Origin): Result<TRow> {
    const parsed = this.createSchema.safeParse(input);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const issues = [...this.foreignFields.issues(parsed.data), ...this.rowIssues(parsed.data)];
    if (issues.length > 0) return { ok: false, issues };
    const row = { ...this.completeRow(this.withDefaults(parsed.data)), origin };
    if (this.splitTakenUnique([row]).taken.length > 0) return DUPLICATE;
    const { inserted, duplicates } = this.repository.insert([row as TInsert]);
    if (duplicates.length > 0) return DUPLICATE;
    this.afterWrite(inserted);
    return { ok: true, data: inserted[0] };
  }

  /**
   * Gives a new row the `default` of every field it leaves out.
   * @param row - parsed row values.
   * @returns the row with the defaults.
   */
  protected withDefaults(row: Record<string, unknown>): Record<string, unknown> {
    const filled = { ...row };
    for (const [key, field] of Object.entries(this.fields)) {
      if (filled[key] === undefined && field.defaultValue !== undefined) filled[key] = field.defaultValue;
    }
    return filled;
  }

  /**
   * Fills values a new valid row left out, before it is written. Default: the row as is.
   * @param row - parsed and checked row values.
   * @returns the row to write.
   */
  protected completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row;
  }

  /**
   * Fills values a batch of valid rows left out (e.g. during import). Default: calls `completeRow` on each row.
   * @param rows - parsed and checked row values.
   * @param indexes - the place of each row among the rows of the import file, from 0.
   * @returns the rows to write.
   */
  protected completeRows(rows: Record<string, unknown>[], indexes: number[] = []): Record<string, unknown>[] {
    void indexes;
    return rows.map((row) => this.completeRow(row));
  }

  /**
   * Runs after rows were written by `create`, `update`, `batchUpdate`, or `import`. Default: nothing.
   * @param rows - the written rows; never empty.
   */
  protected afterWrite(rows: TRow[]): void {
    void rows;
  }

  /**
   * Drops rows whose `.unique()` field value matches, by `matchKey`, a stored row or an earlier row of the batch.
   * Used by import for the whole file, and by `create` / `update` for one row.
   * @param rows - validated rows, in order.
   * @param id - id of the row being updated, which is not compared with itself.
   * @returns rows to write, and the rows dropped as duplicates.
   */
  protected splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const unique = Object.entries(this.fields).filter(([, field]) => field.isUnique);
    if (unique.length === 0 || rows.length === 0) return { fresh: rows, taken: [] };
    const stored = this.storedRows().filter((r) => r.id !== id) as Record<string, unknown>[];
    const seen = unique.map(([key, field]) => new Set(stored.map((r) => field.matchKey(r[key]))));
    const fresh: Record<string, unknown>[] = [];
    const taken: Record<string, unknown>[] = [];
    for (const row of rows) {
      const keys = unique.map(([key, field]) => (row[key] === undefined ? undefined : field.matchKey(row[key])));
      if (keys.some((k, i) => k !== undefined && seen[i].has(k))) {
        taken.push(row);
        continue;
      }
      keys.forEach((k, i) => k !== undefined && seen[i].add(k));
      fresh.push(row);
    }
    return { fresh, taken };
  }

  /**
   * The stored row a change is checked against. By default the row `get` answers; a service whose rows cost to read
   * whole answers what the checks need of it.
   * @param id - row id.
   */
  protected storedRow(id: number): TRow | null {
    return this.get(id);
  }

  /** Every stored row, for the check of the unique fields; as `storedRow`. */
  protected storedRows(): TRow[] {
    return this.repository.find({});
  }

  /**
   * Cross-field or lookup checks on a row that already passed its field schemas (e.g. "currency exists").
   * Runs on `create`, on `update` (stored row merged with the patch), and on every imported row. Default: no extra checks.
   * @param row - parsed row values.
   * @returns issues; empty when the row is valid.
   */
  protected rowIssues(row: Record<string, unknown>): Issue[] {
    void row;
    return [];
  }

  /**
   * Validates patch and updates the row.
   * Row checks and the conflict check run against the row merged with the patch, excluding the row itself.
   * @param id - row id.
   * @param patch - partial row values.
   * @returns `Result` with the updated row, or validation/duplicate/not-found issues.
   */
  update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    const existing = this.storedRow(id);
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return parsed;
    const changes = parsed.data;
    const issues = [...this.foreignFields.issues(changes), ...this.rowIssues({ ...existing, ...changes })];
    if (issues.length > 0) return { ok: false, issues };
    if (this.splitTakenUnique([changes], id).taken.length > 0) return DUPLICATE;
    const { updated, duplicated } = this.repository.update([id], manualPatch(changes) as Partial<TInsert>);
    if (duplicated) return DUPLICATE;
    if (updated.length > 0) this.afterWrite(updated);
    return { ok: true, data: updated[0] ?? existing };
  }

  /**
   * Validates patch and applies it to all selected rows.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial row values.
   * @returns `Result` with the number of rows updated, or validation/duplicate issues.
   */
  batchUpdate(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
  ): Result<UpdateResult> {
    const batchIssues = this.batchIssues(patch);
    if (batchIssues.length > 0) return { ok: false, issues: batchIssues };
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return parsed;
    const referenceIssues = this.foreignFields.issues(parsed.data);
    if (referenceIssues.length > 0) return { ok: false, issues: referenceIssues };
    const { updated, duplicated } = this.repository.update(
      this.toRepoSelection(selection),
      manualPatch(parsed.data) as Partial<TInsert>,
    );
    if (duplicated) return DUPLICATE;
    if (updated.length > 0) this.afterWrite(updated);
    return { ok: true, data: { updated: updated.length } };
  }

  /**
   * What the selected rows share, to start a batch update from.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns for every field of `batchFields`, the value every selected row has; `null` when the rows differ, the
   * value is empty, or nothing is selected. The not-supported issue when `batchFields` is empty.
   */
  batchValues(selection: TableSelection<FilterDtoOf<TFields>, TRow>): Result<Record<string, unknown>> {
    const fields = this.batchFields;
    if (fields.length === 0) return { ok: false, issues: [{ message: errorBatchUpdateNotSupported }] };
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] }) as Record<
      string,
      unknown
    >[];
    const shared = (field: string) =>
      rows.length > 0 && rows.every((row) => row[field] === rows[0][field]) ? (rows[0][field] ?? null) : null;
    return { ok: true, data: Object.fromEntries(fields.map((field) => [field, shared(field)])) };
  }

  /**
   * Validates a patch. A key present with `''` or `null` clears a nullable field and is required by any other field;
   * an absent or `undefined` key leaves the field unchanged.
   * @param patch - partial row values.
   * @returns the fields the patch changes, with `null` for cleared fields, or validation issues.
   */
  protected parsePatch(patch: Record<string, unknown>): Result<Record<string, unknown>> {
    const cleared: Record<string, null> = {};
    const issues: Issue[] = [];
    const rest: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      const field = this.fields[key];
      if (!field || (value !== '' && value !== null)) rest[key] = value;
      else if (field.isNullable) cleared[key] = null;
      else issues.push({ field: key, message: errorRequired(key) });
    }
    const parsed = this.updateSchema.safeParse(rest);
    if (!parsed.success) issues.push(...zodIssues(parsed.error));
    if (issues.length > 0 || !parsed.success) return { ok: false, issues };
    const changes = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
    return { ok: true, data: { ...changes, ...cleared } };
  }

  /**
   * Fields `batchUpdate` may change. Default: every field except unique ones, since one value on many rows would
   * repeat it; empty means batch update is not supported.
   * @returns field keys.
   */
  protected get batchFields(): string[] {
    return Object.keys(this.fields).filter((key) => !this.fields[key].isUnique);
  }

  /**
   * Checks that a batch patch changes only `batchFields`.
   * @param patch - partial row values.
   * @returns the not-supported issue when `batchFields` is empty, otherwise one issue per other field in the patch.
   */
  protected batchIssues(patch: Record<string, unknown>): Issue[] {
    const allowed = this.batchFields;
    if (allowed.length === 0) return [{ message: errorBatchUpdateNotSupported }];
    return Object.keys(patch)
      .filter((key) => patch[key] !== undefined && !allowed.includes(key))
      .map((field) => ({ field, message: errorBatchFieldNotSupported(field) }));
  }

  /**
   * Deletes the row with the given id. Idempotent: a missing id is reported as success with `deleted: 0`.
   * A row that another table still references is kept and reported as an issue.
   * @param id - row id.
   * @returns `Result` with `deleted` set to `1` if a row was deleted, `0` if no row matched.
   */
  delete(id: number): Result<DeleteResult> {
    const { deleted, blocked } = this.repository.delete([id]);
    if (blocked.length > 0)
      return { ok: false, issues: [{ message: this.referencedMessage(blocked[0].referencedBy) }] };
    if (deleted.length > 0) this.afterDelete(deleted);
    return { ok: true, data: { deleted: deleted.length } };
  }

  /**
   * Deletes all selected rows that no other table references; the others are kept and reported.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns `Result` with the number of rows deleted and failed, and each failed row with the reason.
   */
  batchDelete(selection: TableSelection<FilterDtoOf<TFields>, TRow>): Result<BatchDeleteResult<TRow>> {
    const { deleted, blocked } = this.repository.delete(this.toRepoSelection(selection));
    if (deleted.length > 0) this.afterDelete(deleted);
    const errors = blocked.map(({ row, referencedBy }) => ({ row, message: this.referencedMessage(referencedBy) }));
    return { ok: true, data: { deleted: deleted.length, failed: errors.length, errors } };
  }

  /**
   * The records that point at a row and keep it from being deleted.
   * @param id - row id.
   * @returns one entry per table that has any, A→Z by table; empty for a row nothing points at or an unknown id.
   */
  relations(id: number): Relation[] {
    return this.repository.relations(id);
  }

  /**
   * Runs after rows were deleted by `delete` or `batchDelete`. Default: nothing.
   * @param rows - the deleted rows; never empty.
   */
  protected afterDelete(rows: TRow[]): void {
    void rows;
  }

  /**
   * Reason a row cannot be deleted while rows of another table point at it.
   * @param referencedBy - name of the referencing table.
   * @returns the message.
   */
  protected referencedMessage(referencedBy: string): string {
    return errorReferenced(this.rowsName, referencedBy);
  }

  /** The service's rows as the reason of a kept row names them; default: the table's name. */
  protected get rowsName(): string {
    return this.repository.name;
  }

  /**
   * The ids of the selected rows.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns the ids, in no order.
   */
  selectedIds(selection: TableSelection<FilterDtoOf<TFields>, TRow>): number[] {
    if (Array.isArray(selection)) return selection;
    return this.repository.export({ selection: this.toRepoSelection(selection), sort: [] }).map((row) => row.id);
  }

  /**
   * Translates a service-level `TableSelection` (id list, or filter DTO with optional `excludeIds`) into a repo `Selection`.
   * @param s - id list or filter DTO.
   * @returns repository-level selection.
   */
  protected toRepoSelection(s: TableSelection<FilterDtoOf<TFields>, TRow>): Selection<TRow> {
    if (Array.isArray(s)) return s;
    const { excludeIds, ...rest } = s;
    return { ...this.toRepoFilter(rest as FilterDtoOf<TFields>), excludeIds };
  }
}

/**
 * Adds CSV-shaped import/export on top of `CrudService`.
 */
export abstract class ImportService<
  TRow extends { id: number },
  TInsert,
  TFields extends Record<string, Field>,
  TColumn extends keyof TRow = keyof TRow,
  TSavedElsewhere = never,
> extends CrudService<TRow, TInsert, TFields, TColumn, TSavedElsewhere> {
  protected onDuplicate: DuplicatePolicy = 'skip';

  /**
   * @param repository - storage of the service's rows.
   * @param now - clock that sets today's date: future dates are rejected and help guess the date format.
   */
  constructor(
    repository: Repository<TRow, TInsert, TColumn>,
    protected readonly now: () => Date = () => new Date(),
  ) {
    super(repository);
  }

  protected importSchema(formats: Formats): z.ZodObject<z.ZodRawShape> {
    const shape: Record<string, z.ZodType> = {};
    for (const [key, field] of Object.entries(this.fields)) {
      if (field.isImported) shape[key] = field.schemaImport(formats);
    }
    return z.object(shape);
  }

  /**
   * Today's local calendar date, from the service's clock.
   * @returns `YYYY-MM-DD`.
   */
  protected today(): string {
    return localDate(this.now());
  }

  /**
   * What callers may send: the fields `batchUpdate` changes, the required and optional import fields,
   * and the columns `export` accepts.
   * @returns the description; constant for the service.
   */
  describe(): ServiceDescription {
    const entries = Object.entries(this.fields).filter(([, field]) => field.isImported);
    return {
      batchFields: this.batchFields,
      importFields: {
        required: entries.filter(([, f]) => !f.isImportOptional).map(([key, f]) => f.importName(key)),
        optional: entries.filter(([, f]) => f.isImportOptional).map(([key, f]) => f.importName(key)),
      },
      exportColumns: this.exportColumns(),
    };
  }

  /**
   * Imports a user-supplied CSV-shaped table. Rows get `origin = 'imported'`; existing keys follow `onDuplicate`.
   * @param data - rows where the first row is the header and the rest are data rows; cell values are trimmed.
   * @param options - column mapping and formats of the file's date and number cells; a format left out is guessed.
   *   Without a mapping, a header is read in any case and with spaces for underscores: `Original Amount`.
   * @returns counts of inserted, updated, duplicate, and failed rows; `duplicateRows` is a CSV-shaped table of the rows skipped as duplicates; `failedRows` is a CSV-shaped table of failed rows with an appended `Error` column, empty when nothing failed; the formats the file was read with.
   */
  import(data: string[][], options: ImportOptions = {}): ImportResult {
    // Without a mapping a column goes by its header, read in any case and with spaces for underscores.
    const [fileHeader = [], ...rows] = data;
    const read = options.columns ? data : [fileHeader.map(headerKey), ...rows];
    const result = withFileHeader(
      this.importRows(read, { ...options, onDuplicate: this.onDuplicate, origin: 'imported' }),
      fileHeader,
    );
    const how = (passed: unknown) => (passed === undefined ? 'guessed' : 'passed');
    const { decimal, group } = result.numberFormat;
    log.info(
      `Import formats: date ${result.dateFormat} (${how(options.dateFormat)}), ` +
        `number decimal "${decimal}" group "${group}" (${how(options.numberFormat)})`,
    );
    return result;
  }

  /**
   * Loads first-launch default data. Same parsing and validation as `import`, but rows get `origin = 'preloaded'`
   * and existing keys are always skipped, never overwritten.
   * @param data - rows where the first row is the header and the rest are data rows.
   * @returns the same counts as `import`.
   */
  seed(data: string[][]): ImportResult {
    return this.importRows(data, {
      onDuplicate: 'skip',
      origin: 'preloaded',
      ...DEFAULT_FORMATS,
    });
  }

  /**
   * Shared body of `import` and `seed`: maps the header, validates each row, writes the valid ones, and reports failures.
   * @param data - rows where the first row is the header and the rest are data rows; cell values are trimmed.
   * @param opts - duplicate handling, the origin stamped on every written row, the column mapping, and the formats
   * cells are read with; a format left out is guessed from the file.
   * @returns counts plus the CSV-shaped duplicates and error tables and the formats used.
   */
  protected importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rawRows] = data;
    // A mapped column names its field by its key or by its import name: `stock` for `stock_id`. With a mapping, a
    // column it leaves out is not read; without one, a column goes by its header.
    const columns = opts.columns;
    const keys = header.map((h) => this.fieldKeyOf(columns ? (columns[h] ?? '') : h));
    const records = rawRows.map((rawRow) => toRecord(keys, rawRow));
    const formats = this.resolveFormats(records, opts);
    if (rawRows.length === 0)
      return {
        imported: 0,
        updated: 0,
        duplicates: 0,
        duplicateRows: [],
        failed: 0,
        failedRows: [],
        ...formats,
        created: {},
      };
    const schema = this.importSchema(formats);

    const errors: { index: number; error: string }[] = [];
    const parsed: { index: number; data: Record<string, unknown> }[] = [];
    for (const [index, record] of records.entries()) {
      const result = schema.safeParse(record);
      const issues = result.success ? this.rowIssues(result.data) : result.error.issues;
      if (result.success && issues.length === 0) parsed.push({ index, data: result.data });
      else errors.push({ index, error: joinMessages(issues) });
    }

    const { results, created } = this.foreignFields.resolveLabels(parsed.map(({ data }) => data));
    const validRows: Record<string, unknown>[] = [];
    const validIndexes: number[] = [];
    for (const [i, resolved] of results.entries()) {
      if (resolved.ok) {
        validRows.push(resolved.data);
        validIndexes.push(parsed[i].index);
      } else errors.push({ index: parsed[i].index, error: joinMessages(resolved.issues) });
    }
    const completed = this.completeRows(
      validRows.map((row) => this.withDefaults(row)),
      validIndexes,
    );
    const validDtos = completed.map((data) => ({ ...data, origin: opts.origin }));
    const fileIndex = new Map<unknown, number>(validDtos.map((dto, i) => [dto, validIndexes[i]]));
    errors.sort((a, b) => a.index - b.index);

    const { fresh, taken } = this.splitTakenUnique(validDtos);
    const { rows, duplicates, changed, ...written } = this.write(fresh as TInsert[], opts.onDuplicate, fileIndex);
    const changedIndexes = (changed ?? []).map((row) => fileIndex.get(row) as number).sort((a, b) => a - b);
    const duplicateIndexes = [...taken, ...duplicates].map((row) => fileIndex.get(row) as number).sort((a, b) => a - b);
    if (rows.length > 0) this.afterWrite(rows);

    for (const [column, labels] of Object.entries(created)) {
      log.info(`Import created ${pluralize(column, labels.length, true)}: ${labels.join(', ')}`);
    }

    return {
      ...written,
      duplicates: duplicateIndexes.length,
      duplicateRows: duplicateTable(header, rawRows, duplicateIndexes),
      failed: errors.length,
      failedRows: errorTable(header, rawRows, errors),
      ...formats,
      created: Object.fromEntries(Object.entries(created).map(([column, labels]) => [column, labels.length])),
      ...(changed
        ? { changed: changedIndexes.length, changedRows: duplicateTable(header, rawRows, changedIndexes) }
        : {}),
    };
  }

  /**
   * Field key a file column belongs to: the field whose import name is the column's header (e.g. `category` for
   * `category_id`), otherwise the header itself.
   * @param header - file column header.
   * @returns the field key.
   */
  private fieldKeyOf(header: string): string {
    const match = Object.entries(this.fields).find(([key, field]) => field.importName(key) === header);
    return match ? match[0] : header;
  }

  /**
   * Formats to read the file with: each passed format as is, each missing one guessed from its first column.
   * @param records - file rows keyed by field.
   * @param passed - formats passed by the caller.
   * @returns the date and number formats to use.
   */
  private resolveFormats(records: Record<string, string>[], passed: Partial<Formats>): Formats {
    return {
      dateFormat: passed.dateFormat ?? guessDateFormat(this.firstColumn(records, DateField), this.today()),
      numberFormat: passed.numberFormat ?? guessNumberFormat(this.firstColumn(records, NumberField)),
    };
  }

  /**
   * Values of the first field of the given type, in `fields` order, that has a non-empty value in the file.
   * @param records - file rows keyed by field.
   * @param type - field class to look for.
   * @returns that column's values, or an empty list when no such column has values.
   */
  private firstColumn(records: Record<string, string>[], type: abstract new (...args: never[]) => Field): string[] {
    for (const [key, field] of Object.entries(this.fields)) {
      if (!(field instanceof type)) continue;
      const values = records.map((r) => r[key] ?? '');
      if (values.some(Boolean)) return values;
    }
    return [];
  }

  /**
   * Writes validated rows: `skip` inserts only new keys, `overwrite` also replaces changed existing rows.
   * @param rows - validated rows ready for the repository.
   * @param onDuplicate - what to do with keys that already exist.
   * @param indexes - the place of each given row among the rows of the file, from 0 after the header.
   * @returns imported / updated counts, the given rows not written as duplicates, and the rows inserted or updated.
   */
  protected write(
    rows: TInsert[],
    onDuplicate: DuplicatePolicy,
    indexes?: Map<unknown, number>,
  ): WriteCounts<TRow, TInsert> {
    void indexes;
    if (onDuplicate === 'skip') {
      const { inserted, duplicates } = this.repository.insert(rows);
      return { imported: inserted.length, updated: 0, duplicates, rows: inserted };
    }
    const { inserted, updated, duplicates } = this.repository.upsert(rows);
    return {
      imported: inserted.length,
      updated: updated.length,
      duplicates,
      rows: [...inserted, ...updated],
    };
  }

  /**
   * Checks the columns asked for by `export`.
   * @param columns - ordered column keys.
   * @returns one issue per problem; empty when the columns are valid.
   */
  private exportColumnIssues(columns: TColumn[]): Issue[] {
    if (columns.length === 0) return [{ message: errorExportColumnsRequired }];
    const allowed = this.exportColumns();
    const unknown = columns.filter((c) => !allowed.includes(String(c)));
    const repeated = columns.filter((c, i) => columns.indexOf(c) !== i);
    return [
      ...[...new Set(unknown)].map((c) => ({ message: errorUnknownExportColumn(String(c)) })),
      ...[...new Set(repeated)].map((c) => ({ message: errorDuplicateExportColumn(String(c)) })),
    ];
  }

  /**
   * Column keys `export` accepts. Default: every column of the table.
   * @returns allowed column keys.
   */
  protected exportColumns(): string[] {
    return this.repository.columns.map((c) => this.fields[c as string]?.importName(c as string) ?? String(c));
  }

  /**
   * Returns a CSV-shaped table for the selected rows: a header row of column names followed by formatted cell values.
   * Each cell is rendered via the matching field's `exportFormat`, falling back to a stringified value.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds` and sort.
   * @param columns - ordered column keys.
   * @returns header row plus one row per selected entity, or issues when the columns are invalid.
   */
  export(selection: TableSelection<FilterDtoOf<TFields>, TRow>, columns: TColumn[]): Result<string[][]> {
    const issues = this.exportColumnIssues(columns);
    if (issues.length > 0) return { ok: false, issues };
    const rows = this.foreignFields.addLabels(this.exportRows(selection)) as Record<string, unknown>[];
    const header = columns.map(String);
    const formatters = header.map((column) => this.formatField(column));
    return { ok: true, data: [header, ...rows.map((row) => formatters.map((format) => format(row)))] };
  }

  /**
   * Rows `export` writes, in the selection's sort order.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds` and sort.
   * @returns every selected row.
   */
  protected exportRows(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const opts = Array.isArray(selection) ? undefined : selection;
    return this.repository.export({
      selection: this.toRepoSelection(selection),
      sort: this.toRepoSort(opts?.sortBy, opts?.sortOrder),
    });
  }

  /**
   * Formats one export column of a row: through the field of that name, otherwise as a plain string (a label such as
   * `category`, a converted amount).
   * @param column - export column name.
   * @returns formatter of that column's cell.
   */
  protected formatField(column: string): (row: Record<string, unknown>) => string {
    const field = this.fields[column];
    if (!field) return (row) => plainCell(row[column]);
    return (row) => field.exportFormat(row[column]);
  }
}

/** A cell of a dash alone, which some files write for no value: a hyphen, a figure, en, em, or horizontal dash, or a minus. */
const DASH_ONLY = /^[-\u2012\u2013\u2014\u2015\u2212]$/;

/**
 * A cell as import reads it: trimmed, and empty for a dash alone.
 * @param cell - file cell.
 */
export function importCell(cell: string | undefined): string {
  const trimmed = (cell ?? '').trim();
  return DASH_ONLY.test(trimmed) ? '' : trimmed;
}

/**
 * Converts a row from an array to an object by field key.
 * @example
 * toRecord(['date', 'amount', 'category'], ['2026-10-01', ' 12.50 ', '—']);
 * // => { date: '2026-10-01', amount: '12.50', category: '' }
 * @param keys - field key of each file column.
 * @param rawRow - file row.
 * @returns the trimmed cells by field key; empty for a missing cell and for a dash alone.
 */
function toRecord(keys: string[], rawRow: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((key, i) => [key, importCell(rawRow[i])]));
}

/**
 * CSV-shaped table of the rows import could not write.
 * @param header - file header.
 * @param rawRows - file data rows.
 * @param errors - index and reason of each failed row, in file order.
 * @returns the header with an `Error` column, then each failed row with its reason; empty when nothing failed.
 */
function errorTable(header: string[], rawRows: string[][], errors: { index: number; error: string }[]): string[][] {
  if (errors.length === 0) return [];
  return [[...header, 'Error'], ...errors.map(({ index, error }) => [...rawRows[index], error])];
}

/**
 * CSV-shaped table of the rows import skipped as duplicates.
 * @param header - file header.
 * @param rawRows - file data rows.
 * @param indexes - indexes of the skipped rows, in file order.
 * @returns the header, then each skipped row as in the file; empty when nothing was skipped.
 */
function duplicateTable(header: string[], rawRows: string[][], indexes: number[]): string[][] {
  if (indexes.length === 0) return [];
  return [header, ...indexes.map((index) => rawRows[index])];
}

/**
 * Cell of an export column that belongs to no field (e.g. a converted amount).
 * @param value - stored value.
 * @returns the value as text; empty for no value.
 */
function plainCell(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return String(value);
  return '';
}

/**
 * The key a header of a file stands for: trimmed, in lower case, with underscores for spaces.
 * @param header - a header of a file, such as `Original Amount`.
 * @returns the key, such as `original_amount`.
 */
function headerKey(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, '_');
}

/**
 * An import result whose tables of rows start with the header of the file, as the file has it.
 * @param result - the result of an import of the file with its header read as keys.
 * @param fileHeader - the header of the file.
 * @returns the result with the header of the file in place of the keys.
 */
function withFileHeader(result: ImportResult, fileHeader: string[]): ImportResult {
  const restore = (table: string[][]) =>
    table.length === 0 ? table : [[...fileHeader, ...table[0].slice(fileHeader.length)], ...table.slice(1)];
  return {
    ...result,
    duplicateRows: restore(result.duplicateRows),
    failedRows: restore(result.failedRows),
    ...(result.changedRows ? { changedRows: restore(result.changedRows) } : {}),
  };
}
