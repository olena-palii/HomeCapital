import type { DrizzleDB } from './create';
import type { BaseTable } from './schema';
import { Repository } from './repository';
import type { ExportOptions, FilterOptions, ListOptions, SearchSpec, Selection, SortSpec } from './repository';
import type { DeduplicateResult, InsertResult, ListResult, UpdateResult } from './repository';
import { and, asc, count, desc, eq, inArray, like, notInArray, or, sql } from 'drizzle-orm';
import { getTableColumns, isSQLWrapper } from 'drizzle-orm';
import type { InferInsertModel, InferSelectModel, SQL } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

export class DrizzleRepository<T extends BaseTable> implements Repository<InferSelectModel<T>, InferInsertModel<T>> {
  readonly columns: readonly (keyof InferSelectModel<T>)[];
  private readonly uniqueGroups: readonly (readonly (keyof InferSelectModel<T>)[])[];
  private readonly dbColumns: T['_']['columns'];

  constructor(
    private readonly db: DrizzleDB,
    private readonly table: T,
  ) {
    this.dbColumns = getTableColumns(table);
    this.columns = Object.keys(this.dbColumns);
    this.uniqueGroups = readUniqueGroups(table);
  }

  /**
   * Insert the given rows except those that would violate a unique constraint.
   * @param rows - rows to insert; DB-generated fields may be omitted.
   * @returns `inserted` rows with DB-assigned fields populated, and `duplicates` listing rows that were rejected by a unique group.
   */
  insert(rows: InferInsertModel<T>[]): InsertResult<InferSelectModel<T>, InferInsertModel<T>> {
    if (rows.length === 0) return { inserted: [], duplicates: [] };
    const { fresh, duplicates } = this.deduplicate(rows);
    if (fresh.length === 0) return { inserted: [], duplicates };
    const inserted = this.db
      .insert(this.table)
      .values(fresh as T['$inferInsert'][])
      .returning()
      .all() as InferSelectModel<T>[];
    return { inserted, duplicates };
  }

  /**
   * Find all rows matching the filter, without pagination or sorting.
   * @param filter - partial row to match on.
   * @returns matching rows, unordered and unpaginated.
   */
  find(filter: Partial<InferSelectModel<T>>): InferSelectModel<T>[] {
    return this.db
      .select()
      .from(this.table)
      .where(and(...this.equalityConditions(filter)))
      .all();
  }

  /**
   * Paginated, filtered, sortable listing.
   * @param options - filter/search/excludeIds plus required sort, 1-based page, and page size.
   * @returns items for the requested page, total matching rows, and total page count.
   */
  list(options: ListOptions<InferSelectModel<T>>): ListResult<InferSelectModel<T>> {
    const where = this.whereFromFilter(options);
    const total = this.countRows(where);
    const items = this.db
      .select()
      .from(this.table)
      .where(where)
      .orderBy(...this.orderByClauses(options.sort))
      .limit(options.size)
      .offset((options.page - 1) * options.size)
      .all();
    return {
      items,
      total,
      totalPages: Math.ceil(total / options.size),
      page: options.page,
      size: options.size,
    };
  }

  /**
   * Update the selected rows.
   * All-or-nothing: if any row would violate a unique constraint, no rows are changed.
   * @param selection - explicit list of ids, or a filter describing which rows to match.
   * @param patch - partial row; undefined fields are ignored.
   * @returns `updated` rows (empty when nothing was changed) and `duplicated` flagging the unique-violation case.
   */
  update(
    selection: Selection<InferSelectModel<T>>,
    patch: Partial<InferInsertModel<T>>,
  ): UpdateResult<InferSelectModel<T>> {
    if (isEmptyIdList(selection)) return { updated: [], duplicated: false };
    if (!hasDefinedValues(patch)) return { updated: [], duplicated: false };

    const where = this.whereFromSelection(selection);
    try {
      const updated = this.db
        .update(this.table)
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- Drizzle generic mismatch between Partial<InferInsertModel<T>> and T['$inferInsert']
        .set(patch as Partial<T['$inferInsert']>)
        .where(where)
        .returning()
        .all() as InferSelectModel<T>[];
      return { updated, duplicated: false };
    } catch (err) {
      if (isUniqueViolation(err)) return { updated: [], duplicated: true };
      throw err;
    }
  }

  /**
   * Deletes the selected rows.
   * @param selection - explicit list of ids, or a filter describing which rows to match.
   * @returns the number of rows deleted.
   */
  delete(selection: Selection<InferSelectModel<T>>): number {
    if (isEmptyIdList(selection)) return 0;
    return this.db.delete(this.table).where(this.whereFromSelection(selection)).run().changes;
  }

  /**
   * All rows matching the selection, in the given sort order, unpaginated.
   * @param options - selection (ids or filter) and required sort.
   * @returns every matching row.
   */
  export(options: ExportOptions<InferSelectModel<T>>): InferSelectModel<T>[] {
    return this.db
      .select()
      .from(this.table)
      .where(this.whereFromSelection(options.selection))
      .orderBy(...this.orderByClauses(options.sort))
      .all();
  }

  /**
   * Split rows into `fresh` (safe to insert) and `duplicates` (would violate a unique constraint).
   * Defaults are applied before comparison, Duplicates are detected by checking both the batch and the DB.
   * @param rows - candidate rows in input order.
   * @returns `fresh` rows (safe to insert) and `duplicates` rows (would violate a unique constraint).
   */
  deduplicate<R extends Record<string, unknown>>(rows: R[]): DeduplicateResult<R> {
    if (this.uniqueGroups.length === 0) return { fresh: rows, duplicates: [] };
    if (rows.length === 0) return { fresh: [], duplicates: [] };

    const resolved = rows.map((r) => this.resolveDefaults(r));
    const conflictsInDb = new Set<string>();

    for (let g = 0; g < this.uniqueGroups.length; g++) {
      const group = this.uniqueGroups[g];
      const tuples: unknown[][] = [];
      const seenTuples = new Set<string>();
      for (const r of resolved) {
        if (group.some((c) => r[c] === undefined)) continue;
        const tuple = group.map((c) => r[c]);
        const key = JSON.stringify(tuple);
        if (seenTuples.has(key)) continue;
        seenTuples.add(key);
        tuples.push(tuple);
      }
      if (tuples.length === 0) continue;

      const where = or(...tuples.map((t) => and(...group.map((c, i) => eq(this.dbColumns[c], t[i])))));
      const projection = Object.fromEntries(group.map((c) => [c, this.dbColumns[c]]));
      const existing = this.db.select(projection).from(this.table).where(where).all() as Record<string, unknown>[];
      for (const row of existing) {
        conflictsInDb.add(`${g}:${JSON.stringify(group.map((c) => row[c]))}`);
      }
    }

    const fresh: R[] = [];
    const duplicates: R[] = [];
    const seenInBatch = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const r = resolved[i];
      const keys: string[] = [];
      let isDuplicate = false;
      for (let g = 0; g < this.uniqueGroups.length; g++) {
        const group = this.uniqueGroups[g];
        if (group.some((c) => r[c] === undefined)) continue;
        const key = `${g}:${JSON.stringify(group.map((c) => r[c]))}`;
        if (conflictsInDb.has(key) || seenInBatch.has(key)) {
          isDuplicate = true;
          break;
        }
        keys.push(key);
      }
      if (isDuplicate) {
        duplicates.push(rows[i]);
        continue;
      }
      for (const k of keys) seenInBatch.add(k);
      fresh.push(rows[i]);
    }

    return { fresh, duplicates };
  }

  /**
   * Returns a copy of `row` with literal column defaults filled in for any undefined values.
   * Only fixed defaults are applied; computed ones (auto-increment id, sql now(), randomUUID) are left undefined.
   * @param row - candidate values.
   * @returns a new row with defaults applied where possible.
   */
  resolveDefaults(row: Record<string, unknown>): Record<string, unknown> {
    const resolved: Record<string, unknown> = { ...row };
    for (const [name, col] of Object.entries(this.dbColumns as Record<string, { default?: unknown }>)) {
      if (resolved[name] !== undefined) continue;
      const def = col?.default;
      if (def !== undefined && !isSQLWrapper(def)) resolved[name] = def;
    }
    return resolved;
  }

  /**
   * Runs a COUNT(*) with the given WHERE clause.
   * @param where - pre-built SQL condition, or undefined for no filtering.
   * @returns total matching rows.
   */
  private countRows(where: SQL | undefined): number {
    const [{ total }] = this.db.select({ total: count() }).from(this.table).where(where).all();
    return total;
  }

  /**
   * Translates a Selection into a single WHERE clause by dispatching on its shape.
   * @param selection - explicit id list or filter options.
   * @returns the SQL WHERE clause, or undefined if the filter is unconstrained.
   */
  private whereFromSelection(selection: Selection<InferSelectModel<T>>): SQL | undefined {
    return Array.isArray(selection) ? this.whereFromIds(selection) : this.whereFromFilter(selection);
  }

  /**
   * Builds an `id IN (...)` condition for an explicit id list.
   * @param ids - ids to match.
   * @returns the SQL condition.
   */
  private whereFromIds(ids: number[]): SQL {
    return inArray(this.dbColumns.id, ids);
  }

  /**
   * Combines equality filters, excluded ids, and search into a single AND-joined WHERE clause.
   * @param options - filter (equality), excludeIds, and search.
   * @returns the combined SQL condition, or undefined if nothing constrains.
   */
  private whereFromFilter({ filter, excludeIds, search }: FilterOptions<InferSelectModel<T>>): SQL | undefined {
    const conditions: (SQL | undefined)[] = [];
    if (filter) conditions.push(...this.equalityConditions(filter));
    if (excludeIds?.length) conditions.push(notInArray(this.dbColumns.id, excludeIds));
    if (search) conditions.push(this.likeCondition(search));
    return and(...conditions);
  }

  /**
   * Builds one `column = value` SQL condition per defined field in the filter.
   * @param filter - partial row; undefined fields are skipped.
   * @returns array of equality conditions.
   */
  private equalityConditions(filter: Partial<InferSelectModel<T>>): SQL[] {
    return Object.entries(filter as Record<string, unknown>)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => eq(this.dbColumns[key], value));
  }

  /**
   * Builds a case-insensitive, Unicode-aware LIKE condition with literal `%`/`_`/`\` escaping.
   * Multiple columns are OR-joined so the term can match in any of them.
   * @param search - columns to match and term to search for.
   * @returns the LIKE condition, or undefined if the trimmed term is empty or no columns are given.
   */
  private likeCondition(search: SearchSpec<InferSelectModel<T>>): SQL | undefined {
    const term = search.term.trim();
    if (!term || search.columns.length === 0) return undefined;
    const pattern = `%${escapeLike(term.normalize('NFC').toLowerCase())}%`;
    const clauses = search.columns.map((c) => like(sql`lower(${this.dbColumns[c]})`, sql`${pattern} ESCAPE '\\'`));
    return or(...clauses);
  }

  /**
   * Maps sort specs to Drizzle ORDER BY clauses in the given order.
   * When `nulls` is set, emits a raw `<col> <dir> NULLS FIRST|LAST` fragment;
   * otherwise delegates to Drizzle's `asc()` / `desc()` helpers.
   * @param sort - list of column + direction (+ optional nulls) tuples.
   * @returns array of SQL ORDER BY clauses.
   */
  private orderByClauses(sort: SortSpec<InferSelectModel<T>>[]): SQL[] {
    return sort.map((s) => {
      const column = this.dbColumns[s.column];
      if (s.nulls) {
        const direction = s.order === 'desc' ? sql`desc` : sql`asc`;
        const nullsClause = s.nulls === 'first' ? sql`nulls first` : sql`nulls last`;
        return sql`${column} ${direction} ${nullsClause}`;
      }
      return s.order === 'desc' ? desc(column) : asc(column);
    });
  }
}

/**
 * Checks whether a selection is an explicit (but empty) id list — a signal to short-circuit writes.
 * @param selection - the selection to inspect.
 * @returns true when selection is an empty array.
 */
function isEmptyIdList<T>(selection: Selection<T>): boolean {
  return Array.isArray(selection) && selection.length === 0;
}

/**
 * Checks whether a patch has any defined values — i.e. whether applying it would change anything.
 * @param patch - object whose values may include undefined.
 * @returns true when at least one value is not undefined.
 */
function hasDefinedValues(patch: object): boolean {
  return Object.values(patch).some((v) => v !== undefined);
}

/**
 * Escapes `\`, `%`, and `_` so they match literally inside a SQL LIKE pattern instead of acting as wildcards.
 * @param s - raw search term.
 * @returns the escaped term, ready to embed inside `%...%` with `ESCAPE '\\'`.
 */
function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, '\\$&');
}

/**
 * Detects a SQLite UNIQUE/PRIMARY KEY constraint violation on a `better-sqlite3` error.
 * @param err - thrown value from a write statement.
 * @returns true when the error is a unique-constraint violation.
 */
function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: string }).code;
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT_PRIMARYKEY';
}

/**
 * Reads all unique-constraint groups from a table's schema.
 *
 * A "group" is one unique constraint, checked independently. Its columns must be unique *together*.
 * A table can have several groups; violating any one of them is a duplicate.
 *
 * Examples:
 * - `name` unique             → `[["name"]]`                 — 1 group, 1 column
 * - `(code, date)` unique     → `[["code", "date"]]`         — 1 group, 2 columns (only the pair must be unique)
 * - `email` and `username`
 *   independently unique      → `[["email"], ["username"]]`  — 2 groups (either alone is a duplicate)
 *
 * Drizzle stores the two kinds in different places, hence the two loops:
 * - single-column uniques live on each column as `isUnique` (from `text('x').unique()`),
 * - composite uniques live on the table as `uniqueConstraints` (from `uniqueIndex().on(...)`).
 *
 * @param table - drizzle table.
 * @returns one `readonly string[]` per group; column names match the schema definition.
 */
function readUniqueGroups(table: BaseTable): readonly (readonly string[])[] {
  const config = getTableConfig(table);
  const groups: string[][] = [];
  for (const column of config.columns) {
    const isUnique = (column as { isUnique?: boolean }).isUnique;
    if (isUnique) groups.push([column.name]);
  }
  for (const uc of config.uniqueConstraints ?? []) {
    const cols = (uc as { columns?: { name: string }[] }).columns ?? [];
    const names = cols.map((c) => c.name);
    if (names.length > 0) groups.push(names);
  }
  return groups;
}
