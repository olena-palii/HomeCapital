import type { Repository } from '@db';
import type { FilterOptions, ListResult, OneOfSpec, Origin, RangeSpec, Selection, SortSpec } from '@db';
import { z } from 'zod';
import { log } from '@logger';
import { DateField, PositiveNumberField } from './fields';
import type { CreateInputOf, Field, FilterDtoOf } from './fields';
import { errorDuplicate, errorNotFound } from './errors';
import { DEFAULT_FORMATS, guessDateFormat, guessNumberFormat } from './formats';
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
  failed: number;
  errors: string[][];
  /** Date format the file was read with. */
  dateFormat: string;
  /** Number format the file was read with. */
  numberFormat: NumberFormat;
}

export interface ImportOptions<TFields extends Record<string, Field> = Record<string, Field>> {
  /** File header -> field key; a header not listed maps to the field of the same name. */
  columns?: Partial<Record<string, keyof TFields & string>>;
  /** dayjs format of date cells; default `YYYY-MM-DD`. */
  dateFormat?: string;
  /** Number format of number cells; default `.` decimals without grouping. */
  numberFormat?: NumberFormat;
}

export type Issue = { field?: string; message: string };
export type Result<T> = { ok: true; data: T } | { ok: false; issues: Issue[] };
export type Status = { ok: true } | { ok: false; issues: Issue[] };
export type DeleteResult = { deleted: number };
export type UpdateResult = { updated: number };

/**
 * Marks a validated patch as a manual edit. An empty patch (no defined values) is returned unchanged so it stays a no-op.
 * @param patch - validated patch values.
 * @returns the patch with `origin = 'manual'`, or the original patch when it changes nothing.
 */
function manualPatch(patch: Record<string, unknown>): Record<string, unknown> {
  const changes = Object.values(patch).some((v) => v !== undefined);
  return changes ? { ...patch, origin: 'manual' } : patch;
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

  constructor(protected readonly repository: Repository<TRow, TInsert, TColumn>) {}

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
  list(options: ListOptions<FilterDtoOf<TFields>, TRow> = {}): ListResult<TRow> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? 20);
    return this.repository.list({
      ...this.toRepoFilter(options),
      sort: this.toRepoSort(options.sortBy, options.sortOrder),
      page,
      size,
    });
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
   * @param sortBy - primary sort column, or undefined for the default chain.
   * @param sortOrder - direction for the primary column; defaults to `asc`.
   * @returns ordered sort spec list.
   */
  protected toRepoSort(sortBy?: keyof TRow, sortOrder?: 'asc' | 'desc'): SortSpec<TRow>[] {
    if (!sortBy) return this.defaultSort;
    const primary: SortSpec<TRow> = { column: sortBy, order: sortOrder ?? 'asc' };
    return [primary, ...this.defaultSort.filter((s) => s.column !== sortBy)];
  }

  /**
   * Formats a single cell using the matching field's `exportFormat`, or stringifies if no field is registered for the key.
   * @param row - source row.
   * @param key - column key.
   * @returns the formatted cell value (empty string for null/undefined when no field matches).
   */
  protected formatField(row: TRow, key: TColumn): string {
    const val = row[key];
    const field = this.fields[key as string];
    if (field) return field.exportFormat(val);
    return val !== undefined && val !== null ? String(val) : '';
  }
}

/**
 * Adds single-row CRUD and batch write operations on top of `ReadService`.
 */
export abstract class CrudService<
  TRow extends { id: number },
  TInsert,
  TFields extends Record<string, Field>,
  TColumn extends keyof TRow = keyof TRow,
> extends ReadService<TRow, TInsert, TFields, TColumn> {
  protected get createSchema(): z.ZodObject<z.ZodRawShape> {
    const shape: Record<string, z.ZodTypeAny> = {};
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
  create(input: CreateInputOf<TFields>): Result<TRow> {
    const parsed = this.createSchema.safeParse(input);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const issues = this.rowIssues(parsed.data);
    if (issues.length > 0) return { ok: false, issues };
    const { inserted, duplicates } = this.repository.insert([parsed.data as TInsert]);
    if (duplicates.length > 0) return { ok: false, issues: [{ message: errorDuplicate }] };
    return { ok: true, data: inserted[0] };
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
  update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow> {
    const existing = this.repository.find({ id } as Partial<TRow>)[0] ?? null;
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const parsed = this.updateSchema.safeParse(patch);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const changes = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
    const issues = this.rowIssues({ ...existing, ...changes });
    if (issues.length > 0) return { ok: false, issues };
    const { updated, duplicated } = this.repository.update([id], manualPatch(parsed.data) as Partial<TInsert>);
    if (duplicated) return { ok: false, issues: [{ message: errorDuplicate }] };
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
    const parsed = this.updateSchema.safeParse(patch);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const { updated, duplicated } = this.repository.update(
      this.toRepoSelection(selection),
      manualPatch(parsed.data) as Partial<TInsert>,
    );
    if (duplicated) return { ok: false, issues: [{ message: errorDuplicate }] };
    return { ok: true, data: { updated: updated.length } };
  }

  /**
   * Deletes the row with the given id. Idempotent: a missing id is reported as success with `deleted: 0`.
   * @param id - row id.
   * @returns `Result` with `deleted` set to `1` if a row was deleted, `0` if no row matched.
   */
  delete(id: number): Result<DeleteResult> {
    const deleted = this.repository.delete([id]);
    return { ok: true, data: { deleted } };
  }

  /**
   * Deletes all selected rows.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @returns `Result` with `deleted` set to the number of rows removed.
   */
  batchDelete(selection: TableSelection<FilterDtoOf<TFields>, TRow>): Result<DeleteResult> {
    const deleted = this.repository.delete(this.toRepoSelection(selection));
    return { ok: true, data: { deleted } };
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
> extends CrudService<TRow, TInsert, TFields, TColumn> {
  protected onDuplicate: DuplicatePolicy = 'skip';

  protected importSchema(formats: Formats): z.ZodObject<z.ZodRawShape> {
    const shape: Record<string, z.ZodTypeAny> = {};
    for (const [key, field] of Object.entries(this.fields)) {
      shape[key] = field.schemaImport(formats);
    }
    return z.object(shape);
  }

  /**
   * Imports a user-supplied CSV-shaped table. Rows get `origin = 'imported'`; existing keys follow `onDuplicate`.
   * @param data - rows where the first row is the header and the rest are data rows; cell values are trimmed.
   * @param options - column mapping and formats of the file's date and number cells; a format left out is guessed.
   * @returns counts of inserted, updated, duplicate, and failed rows; `errors` is a CSV-shaped table of failed rows with an appended `Error` column, empty when nothing failed; the formats the file was read with.
   */
  import(data: string[][], options: ImportOptions<TFields> = {}): ImportResult {
    const result = this.importRows(data, { ...options, onDuplicate: this.onDuplicate, origin: 'imported' });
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
   * @returns counts plus the CSV-shaped error table and the formats used.
   */
  protected importRows(
    data: string[][],
    opts: ImportOptions<TFields> & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rawRows] = data;
    const keys = header.map((h) => opts.columns?.[h] ?? h);
    const records = rawRows.map((rawRow) => {
      const record: Record<string, string> = {};
      for (let i = 0; i < keys.length; i++) {
        record[keys[i]] = (rawRow[i] ?? '').trim();
      }
      return record;
    });
    const formats = this.resolveFormats(records, opts);
    if (rawRows.length === 0) return { imported: 0, updated: 0, duplicates: 0, failed: 0, errors: [], ...formats };
    const schema = this.importSchema(formats);

    const errors: { rawRow: string[]; error: string }[] = [];
    const validDtos: Record<string, unknown>[] = [];

    for (const [index, rawRow] of rawRows.entries()) {
      const result = schema.safeParse(records[index]);
      const rowIssues = result.success ? this.rowIssues(result.data) : [];
      if (rowIssues.length > 0) {
        errors.push({ rawRow, error: rowIssues.map((i) => i.message).join('; ') });
      } else if (result.success) {
        validDtos.push({ ...result.data, origin: opts.origin });
      } else {
        errors.push({ rawRow, error: result.error.issues.map((i) => i.message).join('; ') });
      }
    }

    const counts = this.write(validDtos as TInsert[], opts.onDuplicate);

    const errorCsv: string[][] =
      errors.length === 0 ? [] : [[...header, 'Error'], ...errors.map(({ rawRow, error }) => [...rawRow, error])];

    return {
      ...counts,
      failed: errors.length,
      errors: errorCsv,
      ...formats,
    };
  }

  /**
   * Formats to read the file with: each passed format as is, each missing one guessed from its first column.
   * @param records - file rows keyed by field.
   * @param passed - formats passed by the caller.
   * @returns the date and number formats to use.
   */
  private resolveFormats(records: Record<string, string>[], passed: Partial<Formats>): Formats {
    return {
      dateFormat: passed.dateFormat ?? guessDateFormat(this.firstColumn(records, DateField)),
      numberFormat: passed.numberFormat ?? guessNumberFormat(this.firstColumn(records, PositiveNumberField)),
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
   * @returns imported / updated / duplicate counts.
   */
  private write(
    rows: TInsert[],
    onDuplicate: DuplicatePolicy,
  ): { imported: number; updated: number; duplicates: number } {
    if (onDuplicate === 'skip') {
      const { inserted, duplicates } = this.repository.insert(rows);
      return { imported: inserted.length, updated: 0, duplicates: duplicates.length };
    }
    const { inserted, updated, duplicates } = this.repository.upsert(rows);
    return { imported: inserted.length, updated: updated.length, duplicates: duplicates.length };
  }

  /**
   * Returns a CSV-shaped table for the selected rows: a header row of column names followed by formatted cell values.
   * Each cell is rendered via the matching field's `exportFormat`, falling back to a stringified value.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds` and sort.
   * @param columns - ordered column keys.
   * @returns header row plus one row per selected entity.
   */
  export(selection: TableSelection<FilterDtoOf<TFields>, TRow>, columns: TColumn[]): string[][] {
    const opts = Array.isArray(selection) ? undefined : selection;
    const rows = this.repository.export({
      selection: this.toRepoSelection(selection),
      sort: this.toRepoSort(opts?.sortBy, opts?.sortOrder),
    });
    const header: string[] = columns.map((c) => String(c));
    return [header, ...rows.map((row) => columns.map((key) => this.formatField(row, key)))];
  }
}
