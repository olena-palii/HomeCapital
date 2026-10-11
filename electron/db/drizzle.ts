import type { DrizzleDB } from './connection';
import { baseColumns } from './schema';
import type { BaseTable } from './schema';
import { Repository } from './repository';
import type {
  ExportOptions,
  FilterOptions,
  ListOptions,
  RangeSpec,
  SearchSpec,
  Selection,
  SortSpec,
} from './repository';
import type { DeduplicateResult, InsertResult, ListResult, UpdateResult, UpsertResult } from './repository';
import { and, asc, count, desc, eq, gte, inArray, like, lte, notInArray, or, sql } from 'drizzle-orm';
import { getTableColumns, isSQLWrapper } from 'drizzle-orm';
import type { InferInsertModel, InferSelectModel, SQL } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

export class DrizzleRepository<T extends BaseTable> implements Repository<InferSelectModel<T>, InferInsertModel<T>> {
  readonly columns: readonly (keyof InferSelectModel<T>)[];
  private readonly uniqueGroups: readonly (readonly (keyof InferSelectModel<T>)[])[];
  private readonly dbColumns: T['_']['columns'];
  /** Columns that make up a row's content: everything except the `baseTable` system columns. */
  private readonly contentColumns: readonly string[];

  constructor(
    private readonly db: DrizzleDB,
    private readonly table: T,
  ) {
    this.dbColumns = getTableColumns(table);
    this.columns = Object.keys(this.dbColumns);
    this.uniqueGroups = readUniqueGroups(table);
    this.contentColumns = this.columns.filter((c) => !(baseColumns as readonly string[]).includes(c as string));
  }

  /**
   * Insert the given rows except those that would violate a unique constraint.
   * Rows are written in chunks inside one transaction, so large batches stay within SQLite's limits.
   * @param rows - rows to insert; DB-generated fields may be omitted.
   * @returns `inserted` rows with DB-assigned fields populated, and `duplicates` listing rows that were rejected by a unique group.
   */
  insert(rows: InferInsertModel<T>[]): InsertResult<InferSelectModel<T>, InferInsertModel<T>> {
    if (rows.length === 0) return { inserted: [], duplicates: [] };
    // One transaction across chunks keeps the insert all-or-nothing; inside another transaction it becomes a savepoint.
    return this.db.transaction(() => {
      const { fresh, duplicates, conflicts } = this.deduplicate(rows);
      const inserted = chunks(fresh, CHUNK_SIZE).flatMap(
        (part) =>
          this.db
            .insert(this.table)
            .values(part as T['$inferInsert'][])
            .returning()
            .all() as InferSelectModel<T>[],
      );
      return { inserted, duplicates: [...duplicates, ...conflicts] };
    });
  }

  /**
   * Insert new rows and overwrite existing ones that conflict on the first unique group.
   * Within the batch only one row per key is kept; the others are duplicates. An existing row with the same content is left untouched.
   * @param rows - candidate rows; DB-generated fields may be omitted.
   * @returns `inserted` new rows, `updated` overwritten rows, and `duplicates` listing input rows that were not written:
   * identical to an existing row, repeating an earlier row's key in the batch, or rejected by another unique group.
   */
  upsert(rows: InferInsertModel<T>[]): UpsertResult<InferSelectModel<T>, InferInsertModel<T>> {
    if (rows.length === 0) return { inserted: [], updated: [], duplicates: [] };
    // One transaction keeps the upsert all-or-nothing and lets per-row updates share a single commit.
    return this.db.transaction(() => {
      const { fresh, duplicates, conflicts } = this.deduplicate(rows);
      // A conflict overwrites the existing row that holds its key; its id comes from that row.
      const existing = this.findExisting(conflicts);
      const updated: InferSelectModel<T>[] = [];
      for (const row of conflicts) {
        const result = this.update([(existing.get(row) as { id: number }).id], row);
        if (result.duplicated) duplicates.push(row);
        else updated.push(...result.updated);
      }
      // insert re-checks fresh rows against what the updates just wrote.
      const { inserted, duplicates: insertDuplicates } = this.insert(fresh);
      return { inserted, updated, duplicates: [...duplicates, ...insertDuplicates] };
    });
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
        // Drizzle generic mismatch between Partial<InferInsertModel<T>> and T['$inferInsert']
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
   * Split rows by whether their unique keys are free, already taken with the same content, or taken with different content.
   * Defaults are applied before key comparison. Each row is checked against the batch first, then against the DB,
   * so only one row per key is kept and the three lists never overlap.
   * @param rows - candidate rows in input order.
   * @returns `fresh` rows (safe to insert); `duplicates` repeating a key seen earlier in the batch, matching an existing row's content,
   * or clashing on a unique group other than the first; and `conflicts` whose first-group key exists in the DB with different content.
   */
  deduplicate<R extends Record<string, unknown>>(rows: R[]): DeduplicateResult<R> {
    if (this.uniqueGroups.length === 0 || rows.length === 0) {
      return { fresh: rows, duplicates: [], conflicts: [] };
    }

    const resolved = rows.map((r) => this.resolveDefaults(r));
    const conflictsInDb = new Set<string>();
    // Full existing rows for the first group, so content can be compared.
    const firstGroupRows = new Map<string, Record<string, unknown>>();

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

      const projection = g === 0 ? this.dbColumns : Object.fromEntries(group.map((c) => [c, this.dbColumns[c]]));
      for (const part of chunks(tuples, CHUNK_SIZE)) {
        const where = or(...part.map((t) => and(...group.map((c, i) => eq(this.dbColumns[c], t[i])))));
        const existing = this.db.select(projection).from(this.table).where(where).all() as Record<string, unknown>[];
        for (const row of existing) {
          const key = `${g}:${JSON.stringify(group.map((c) => row[c]))}`;
          conflictsInDb.add(key);
          if (g === 0) firstGroupRows.set(key, row);
        }
      }
    }

    const fresh: R[] = [];
    const duplicates: R[] = [];
    const conflicts: R[] = [];
    const seenInBatch = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const r = resolved[i];
      const keys = this.uniqueGroups.flatMap((group, g) =>
        group.some((c) => r[c] === undefined) ? [] : [`${g}:${JSON.stringify(group.map((c) => r[c]))}`],
      );
      if (keys.some((k) => seenInBatch.has(k))) {
        duplicates.push(rows[i]);
        continue;
      }
      // Claim the keys for DB matches too, so a later repeat of an existing key counts as a batch duplicate.
      for (const k of keys) seenInBatch.add(k);
      if (!keys.some((k) => conflictsInDb.has(k))) {
        fresh.push(rows[i]);
        continue;
      }
      // Only a first-group match with different content can be overwritten; anything else is a duplicate.
      const current = keys.map((k) => firstGroupRows.get(k)).find((row) => row !== undefined);
      if (current && !this.sameContent(rows[i], current)) conflicts.push(rows[i]);
      else duplicates.push(rows[i]);
    }

    return { fresh, duplicates, conflicts };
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
   * Find the existing DB row for each input row by the first unique group, in chunks to stay within SQLite's limits.
   * @param rows - candidate rows; DB-generated fields may be omitted.
   * @returns map from input row to its existing DB row; rows without a match (or a table without a unique group) are absent.
   */
  private findExisting(rows: InferInsertModel<T>[]): Map<InferInsertModel<T>, InferSelectModel<T>> {
    const group = this.uniqueGroups[0];
    const matches = new Map<InferInsertModel<T>, InferSelectModel<T>>();
    if (!group || rows.length === 0) return matches;
    const keyOf = (r: Record<string, unknown>) => JSON.stringify(group.map((c) => r[c]));
    const keyed = rows.map((row) => ({ row, resolved: this.resolveDefaults(row) }));

    const byKey = new Map<string, InferSelectModel<T>>();
    for (const part of chunks(keyed, CHUNK_SIZE)) {
      const where = or(...part.map(({ resolved }) => and(...group.map((c) => eq(this.dbColumns[c], resolved[c])))));
      const found = this.db.select().from(this.table).where(where).all() as InferSelectModel<T>[];
      for (const row of found) byKey.set(keyOf(row), row);
    }

    for (const { row, resolved } of keyed) {
      const current = byKey.get(keyOf(resolved));
      if (current) matches.set(row, current);
    }
    return matches;
  }

  /**
   * Whether writing `row` over `current` would change no content column.
   * Undefined fields are skipped, because `update` leaves them untouched.
   * @param row - candidate values.
   * @param current - existing DB row.
   * @returns true when every content column the row sets already holds the same value.
   */
  private sameContent(row: Record<string, unknown>, current: Record<string, unknown>): boolean {
    return this.contentColumns.every((c) => row[c] === undefined || row[c] === current[c]);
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
   * Combines equality filters, ranges, allowed value sets, excluded ids, and search into a single AND-joined WHERE clause.
   * @param options - filter (equality), ranges (inclusive bounds), oneOf (allowed values), excludeIds, and search.
   * @returns the combined SQL condition, or undefined if nothing constrains.
   */
  private whereFromFilter({
    filter,
    ranges,
    oneOf,
    excludeIds,
    search,
  }: FilterOptions<InferSelectModel<T>>): SQL | undefined {
    const conditions: (SQL | undefined)[] = [];
    if (filter) conditions.push(...this.equalityConditions(filter));
    if (ranges) conditions.push(...this.rangeConditions(ranges));
    if (oneOf) conditions.push(...oneOf.map((o) => inArray(this.dbColumns[o.column], [...o.values])));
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
   * Builds inclusive `column >= gte` / `column <= lte` conditions; undefined bounds are skipped.
   * @param ranges - columns with optional lower and upper bounds.
   * @returns array of bound conditions.
   */
  private rangeConditions(ranges: RangeSpec<InferSelectModel<T>>[]): SQL[] {
    const conditions: SQL[] = [];
    for (const r of ranges) {
      const column = this.dbColumns[r.column];
      if (r.gte !== undefined) conditions.push(gte(column, r.gte));
      if (r.lte !== undefined) conditions.push(lte(column, r.lte));
    }
    return conditions;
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

/** Rows per SQL statement. Keeps OR chains under SQLite's expression depth limit (1000) and parameters under its variable limit (32766). */
const CHUNK_SIZE = 500;

/**
 * Splits items into consecutive slices of at most `size` elements.
 * @param items - items to split.
 * @param size - maximum slice length.
 * @returns slices in input order.
 */
function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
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
