import type { Repository } from '@db';
import type { FilterOptions, ListResult, Selection, SortSpec } from '@db';
import { z } from 'zod';
import type { CreateInputOf, Field, FilterDtoOf } from './fields';
import { errorDuplicate, errorNotFound } from './errors';

export type SortOrder = 'asc' | 'desc';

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
  duplicates: number;
  failed: number;
  errors: string[][];
}

export type Issue = { field?: string; message: string };
export type Result<T> = { ok: true; data: T } | { ok: false; issues: Issue[] };
export type Status = { ok: true } | { ok: false; issues: Issue[] };
export type DeleteResult = { deleted: number };
export type UpdateResult = { updated: number };

function zodIssues(err: z.ZodError): Issue[] {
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

    for (const [key, field] of Object.entries(this.fields)) {
      const contribution = field.toRepoFilter(input[key]);
      if (contribution !== undefined) repoFilter[key] = contribution;
    }

    const term = typeof input.search === 'string' ? input.search.trim() : '';
    const search = term && this.searchColumns.length > 0 ? { columns: this.searchColumns, term } : undefined;

    return {
      filter: repoFilter as Partial<TRow>,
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
    const { inserted, duplicates } = this.repository.insert([parsed.data as TInsert]);
    if (duplicates.length > 0) return { ok: false, issues: [{ message: errorDuplicate }] };
    return { ok: true, data: inserted[0] };
  }

  /**
   * Validates patch and updates the row.
   * Conflict check runs against the row merged with the patch, excluding the row itself.
   * @param id - row id.
   * @param patch - partial row values.
   * @returns `Result` with the updated row, or validation/duplicate/not-found issues.
   */
  update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow> {
    const existing = this.repository.find({ id } as Partial<TRow>)[0] ?? null;
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const parsed = this.updateSchema.safeParse(patch);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const { updated, duplicated } = this.repository.update([id], parsed.data as Partial<TInsert>);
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
      parsed.data as Partial<TInsert>,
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
  protected get importSchema(): z.ZodObject<z.ZodRawShape> {
    const shape: Record<string, z.ZodTypeAny> = {};
    for (const [key, field] of Object.entries(this.fields)) {
      shape[key] = field.schemaImport;
    }
    return z.object(shape);
  }

  /**
   * Validates a CSV-shaped input, deduplicates against the batch and the DB, and inserts what's left.
   * @param data - rows where the first row is the header and the rest are data rows; cell values are trimmed.
   * @returns counts of inserted, duplicate, and failed rows; `errors` is a CSV-shaped table of failed rows with an appended `Error` column, empty when nothing failed.
   */
  import(data: string[][]): ImportResult {
    if (data.length <= 1) return { imported: 0, duplicates: 0, failed: 0, errors: [] };
    const [header, ...rawRows] = data;

    const errors: { rawRow: string[]; error: string }[] = [];
    const validDtos: Record<string, unknown>[] = [];

    for (const rawRow of rawRows) {
      const record: Record<string, string> = {};
      for (let i = 0; i < header.length; i++) {
        record[header[i]] = (rawRow[i] ?? '').trim();
      }
      const result = this.importSchema.safeParse(record);
      if (result.success) {
        validDtos.push(result.data);
      } else {
        errors.push({ rawRow, error: result.error.issues.map((i) => i.message).join('; ') });
      }
    }

    const { inserted, duplicates } = this.repository.insert(validDtos as TInsert[]);

    const errorCsv: string[][] =
      errors.length === 0 ? [] : [[...header, 'Error'], ...errors.map(({ rawRow, error }) => [...rawRow, error])];

    return {
      imported: inserted.length,
      duplicates: duplicates.length,
      failed: errors.length,
      errors: errorCsv,
    };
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
