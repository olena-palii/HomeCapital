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
  duplicateRows: string[][];
  failed: number;
  failedRows: string[][];
  dateFormat: string;
  numberFormat: NumberFormat;
  created: Record<string, number>;
  changed?: number;
  changedRows?: string[][];
}

export interface ImportOptions {
  columns?: Partial<Record<string, string>>;
  dateFormat?: string;
  numberFormat?: NumberFormat;
}

export type Status = { ok: true } | { ok: false; issues: Issue[] };
export type DeleteResult = { deleted: number };
export type WriteCounts<TRow, TInsert = unknown> = {
  imported: number;
  updated: number;
  duplicates: TInsert[];
  rows: TRow[];
  changed?: TInsert[];
};
export type ServiceDescription = {
  batchFields: string[];
  importFields: { required: string[]; optional: string[] };
  exportColumns: string[];
  searchColumns: string[];
};
export type BatchDeleteResult<TRow> = { deleted: number; failed: number; errors: { row: TRow; message: string }[] };
export type UpdateResult = {
  updated: number;
  following?: number;
  fromRecord?: number;
  otherCurrency?: number;
  locked?: number;
};

function asManualEdit(patch: Record<string, unknown>): Record<string, unknown> {
  const emptyPatchStaysNoOp = Object.keys(patch).length === 0;
  return emptyPatchStaysNoOp ? patch : { ...patch, origin: 'manual' };
}

export const DEFAULT_PAGE_SIZE = 20;

const DUPLICATE: Result<never> = { ok: false, issues: [{ message: errorDuplicate }] };

function joinMessages(issues: { message: string }[]): string {
  return issues.map((i) => i.message).join('; ');
}

export function zodIssues(err: z.ZodError): Issue[] {
  return err.issues.map((i) => ({
    field: i.path.length > 0 ? i.path.join('.') : undefined,
    message: i.message,
  }));
}

export abstract class ReadService<
  TRow extends { id: number },
  TInsert,
  TFields extends Record<string, Field>,
  TColumn extends keyof TRow = keyof TRow,
> {
  protected abstract fields: TFields;
  protected abstract searchColumns: TColumn[];
  protected abstract defaultSort: SortSpec<TRow>[];

  private foreignFieldsBuiltOnFirstUse?: ForeignFields<TFields>;

  constructor(protected readonly repository: Repository<TRow, TInsert, TColumn>) {}

  protected get foreignFields(): ForeignFields<TFields> {
    return (this.foreignFieldsBuiltOnFirstUse ??= new ForeignFields(this.fields));
  }

  get(id: number): TRow | null {
    return this.repository.find({ id } as Partial<TRow>)[0] ?? null;
  }

  list(options: ListOptions<FilterDtoOf<TFields>, TRow> = {}): ListResult<TRow & LabelsOf<TFields>> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? DEFAULT_PAGE_SIZE);
    const result = this.repository.list({
      ...this.toRepoFilter(options),
      sort: this.toRepoSort(options.sortBy, options.sortOrder),
      page,
      size,
    });
    return { ...result, items: this.foreignFields.addLabels(result.items) };
  }

  filledColumns(options: ListOptions<FilterDtoOf<TFields>, TRow> = {}): string[] {
    return this.repository.filled(this.toRepoFilter(options)) as string[];
  }

  labelsBy(key: string): Map<number, string> {
    const rows = this.repository.find({}) as (TRow & Record<string, unknown>)[];
    return new Map(rows.map((row) => [row.id, plainCell(row[key])]));
  }

  matchKey(key: string, value: unknown): unknown {
    const field = this.fields[key];
    return field ? field.matchKey(value) : value;
  }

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

  create(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    return this.insertOne(input, 'manual');
  }

  createImported(input: CreateInputOf<TFields>): Result<TRow> {
    return this.insertOne(input, 'imported');
  }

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

  protected withDefaults(row: Record<string, unknown>): Record<string, unknown> {
    const filled = { ...row };
    for (const [key, field] of Object.entries(this.fields)) {
      if (filled[key] === undefined && field.defaultValue !== undefined) filled[key] = field.defaultValue;
    }
    return filled;
  }

  protected completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row;
  }

  protected completeRows(rows: Record<string, unknown>[], fileIndexes: number[] = []): Record<string, unknown>[] {
    void fileIndexes;
    return rows.map((row) => this.completeRow(row));
  }

  protected afterWrite(rows: TRow[]): void {
    void rows;
  }

  protected splitTakenUnique(
    rows: Record<string, unknown>[],
    updatedId?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const unique = Object.entries(this.fields).filter(([, field]) => field.isUnique);
    if (unique.length === 0 || rows.length === 0) return { fresh: rows, taken: [] };
    const stored = this.storedRows().filter((r) => r.id !== updatedId) as Record<string, unknown>[];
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

  protected storedRow(id: number): TRow | null {
    return this.get(id);
  }

  protected storedRows(): TRow[] {
    return this.repository.find({});
  }

  protected rowIssues(row: Record<string, unknown>): Issue[] {
    void row;
    return [];
  }

  update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    const existing = this.storedRow(id);
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return parsed;
    const changes = parsed.data;
    const issues = [...this.foreignFields.issues(changes), ...this.rowIssues({ ...existing, ...changes })];
    if (issues.length > 0) return { ok: false, issues };
    if (this.splitTakenUnique([changes], id).taken.length > 0) return DUPLICATE;
    const { updated, duplicated } = this.repository.update([id], asManualEdit(changes) as Partial<TInsert>);
    if (duplicated) return DUPLICATE;
    if (updated.length > 0) this.afterWrite(updated);
    return { ok: true, data: updated[0] ?? existing };
  }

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
      asManualEdit(parsed.data) as Partial<TInsert>,
    );
    if (duplicated) return DUPLICATE;
    if (updated.length > 0) this.afterWrite(updated);
    return { ok: true, data: { updated: updated.length } };
  }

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

  protected get batchFields(): string[] {
    return Object.keys(this.fields).filter((key) => !this.fields[key].isUnique);
  }

  protected batchIssues(patch: Record<string, unknown>): Issue[] {
    const allowed = this.batchFields;
    if (allowed.length === 0) return [{ message: errorBatchUpdateNotSupported }];
    return Object.keys(patch)
      .filter((key) => patch[key] !== undefined && !allowed.includes(key))
      .map((field) => ({ field, message: errorBatchFieldNotSupported(field) }));
  }

  delete(id: number): Result<DeleteResult> {
    const { deleted, blocked } = this.repository.delete([id]);
    if (blocked.length > 0)
      return { ok: false, issues: [{ message: this.referencedMessage(blocked[0].referencedBy) }] };
    if (deleted.length > 0) this.afterDelete(deleted);
    return { ok: true, data: { deleted: deleted.length } };
  }

  batchDelete(selection: TableSelection<FilterDtoOf<TFields>, TRow>): Result<BatchDeleteResult<TRow>> {
    const { deleted, blocked } = this.repository.delete(this.toRepoSelection(selection));
    if (deleted.length > 0) this.afterDelete(deleted);
    const errors = blocked.map(({ row, referencedBy }) => ({ row, message: this.referencedMessage(referencedBy) }));
    return { ok: true, data: { deleted: deleted.length, failed: errors.length, errors } };
  }

  relations(id: number): Relation[] {
    return this.repository.relations(id);
  }

  protected afterDelete(rows: TRow[]): void {
    void rows;
  }

  protected referencedMessage(referencedBy: string): string {
    return errorReferenced(this.rowsName, referencedBy);
  }

  protected get rowsName(): string {
    return this.repository.name;
  }

  selectedIds(selection: TableSelection<FilterDtoOf<TFields>, TRow>): number[] {
    if (Array.isArray(selection)) return selection;
    return this.repository.export({ selection: this.toRepoSelection(selection), sort: [] }).map((row) => row.id);
  }

  protected toRepoSelection(s: TableSelection<FilterDtoOf<TFields>, TRow>): Selection<TRow> {
    if (Array.isArray(s)) return s;
    const { excludeIds, ...rest } = s;
    return { ...this.toRepoFilter(rest as FilterDtoOf<TFields>), excludeIds };
  }
}

export abstract class ImportService<
  TRow extends { id: number },
  TInsert,
  TFields extends Record<string, Field>,
  TColumn extends keyof TRow = keyof TRow,
  TSavedElsewhere = never,
> extends CrudService<TRow, TInsert, TFields, TColumn, TSavedElsewhere> {
  protected onDuplicate: DuplicatePolicy = 'skip';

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

  protected today(): string {
    return localDate(this.now());
  }

  describe(): ServiceDescription {
    const entries = Object.entries(this.fields).filter(([, field]) => field.isImported);
    return {
      batchFields: this.batchFields,
      importFields: {
        required: entries.filter(([, f]) => !f.isImportOptional).map(([key, f]) => f.importName(key)),
        optional: entries.filter(([, f]) => f.isImportOptional).map(([key, f]) => f.importName(key)),
      },
      exportColumns: this.exportColumns(),
      searchColumns: this.searchColumns.map(String),
    };
  }

  import(data: string[][], options: ImportOptions = {}): ImportResult {
    const [fileHeader = [], ...rows] = data;
    const read = options.columns ? data : [fileHeader.map(headerAsFieldKey), ...rows];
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

  seed(data: string[][]): ImportResult {
    return this.importRows(data, {
      onDuplicate: 'skip',
      origin: 'preloaded',
      ...DEFAULT_FORMATS,
    });
  }

  protected importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rawRows] = data;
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

  private fieldKeyOf(header: string): string {
    const match = Object.entries(this.fields).find(([key, field]) => field.importName(key) === header);
    return match ? match[0] : header;
  }

  private resolveFormats(records: Record<string, string>[], passed: Partial<Formats>): Formats {
    return {
      dateFormat: passed.dateFormat ?? guessDateFormat(this.firstColumn(records, DateField), this.today()),
      numberFormat: passed.numberFormat ?? guessNumberFormat(this.firstColumn(records, NumberField)),
    };
  }

  private firstColumn(records: Record<string, string>[], type: abstract new (...args: never[]) => Field): string[] {
    for (const [key, field] of Object.entries(this.fields)) {
      if (!(field instanceof type)) continue;
      const values = records.map((r) => r[key] ?? '');
      if (values.some(Boolean)) return values;
    }
    return [];
  }

  protected write(
    rows: TInsert[],
    onDuplicate: DuplicatePolicy,
    fileIndexes?: Map<unknown, number>,
  ): WriteCounts<TRow, TInsert> {
    void fileIndexes;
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

  protected exportColumns(): string[] {
    return this.repository.columns.map((c) => this.fields[c as string]?.importName(c as string) ?? String(c));
  }

  export(selection: TableSelection<FilterDtoOf<TFields>, TRow>, columns: TColumn[]): Result<string[][]> {
    const issues = this.exportColumnIssues(columns);
    if (issues.length > 0) return { ok: false, issues };
    const rows = this.foreignFields.addLabels(this.exportRows(selection)) as Record<string, unknown>[];
    const header = columns.map(String);
    const formatters = header.map((column) => this.formatField(column));
    return { ok: true, data: [header, ...rows.map((row) => formatters.map((format) => format(row)))] };
  }

  protected exportRows(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const opts = Array.isArray(selection) ? undefined : selection;
    return this.repository.export({
      selection: this.toRepoSelection(selection),
      sort: this.toRepoSort(opts?.sortBy, opts?.sortOrder),
    });
  }

  protected formatField(column: string): (row: Record<string, unknown>) => string {
    const field = this.fields[column];
    if (!field) return (row) => plainCell(row[column]);
    return (row) => field.exportFormat(row[column]);
  }
}

const DASH_ALONE_IS_NO_VALUE = /^[-\u2012\u2013\u2014\u2015\u2212]$/;

export function importCell(cell: string | undefined): string {
  const trimmed = (cell ?? '').trim();
  return DASH_ALONE_IS_NO_VALUE.test(trimmed) ? '' : trimmed;
}

function toRecord(keys: string[], rawRow: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((key, i) => [key, importCell(rawRow[i])]));
}

function errorTable(header: string[], rawRows: string[][], errors: { index: number; error: string }[]): string[][] {
  if (errors.length === 0) return [];
  return [[...header, 'Error'], ...errors.map(({ index, error }) => [...rawRows[index], error])];
}

function duplicateTable(header: string[], rawRows: string[][], indexes: number[]): string[][] {
  if (indexes.length === 0) return [];
  return [header, ...indexes.map((index) => rawRows[index])];
}

function plainCell(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return String(value);
  return '';
}

function headerAsFieldKey(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, '_');
}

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
