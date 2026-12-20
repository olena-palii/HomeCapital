import type { DrizzleDB } from './connection';
import * as schema from './schema';
import { baseColumns } from './schema';
import type { ReadRepository, Repository } from './repository';
import type { ExportOptions, FilterOptions, ListOptions, Selection, SumOptions, SumRow, Totals } from './repository';
import type { DeleteResult, InsertResult, ListResult, Relation, UpdateResult, UpsertResult } from './repository';
import { and, count, eq, inArray, max, min, or, placeholder, sql } from 'drizzle-orm';
import { getTableColumns, getViewSelectedFields, is, isSQLWrapper } from 'drizzle-orm';
import type { AnyColumn, SQL } from 'drizzle-orm';
import { getTableConfig, getViewConfig, SQLiteTable, SQLiteView } from 'drizzle-orm/sqlite-core';
import type { PreparedQueryConfig, SQLiteColumn, SQLitePreparedQuery } from 'drizzle-orm/sqlite-core';
import { Query } from './query';
import type { Columns } from './query';

/** A table or a view with an `id` column. */
export type ReadSource = (SQLiteTable | SQLiteView) & { id: AnyColumn };
/** A table with an `id` column. */
export type TableSource = SQLiteTable & { id: AnyColumn };

type InferSelectModel<T extends ReadSource> = T['$inferSelect'];
type InferInsertModel<T extends TableSource> = T['$inferInsert'];

/** A foreign key of another table pointing at this table: `table.column` references `target` of this table. */
type Reference = { table: SQLiteTable; tableName: string; column: SQLiteColumn; target: string };
type DeduplicateResult<R, TRow> = { fresh: R[]; duplicates: R[]; conflicts: { row: R; current: TRow }[] };
/** A prepared insert or update and the columns whose values it takes by key. */
type PreparedWrite = { statement: SQLitePreparedQuery<PreparedQueryConfig>; columns: [string, SQLiteColumn][] };

/** Reads of a table or a view: find, list, and export. */
export class DrizzleReadRepository<T extends ReadSource> implements ReadRepository<InferSelectModel<T>> {
  readonly name: string;
  readonly columns: readonly (keyof InferSelectModel<T>)[];
  protected readonly dbColumns: Columns;
  /** WHERE and ORDER BY clauses over this source's columns. */
  protected readonly query: Query;

  /**
   * @param db - open connection that runs the queries: the app's database file, or an in-memory one in tests.
   * @param dbTable - definition of the table or view (e.g. `categories`); it holds no data.
   */
  constructor(
    protected readonly db: DrizzleDB,
    protected readonly dbTable: T,
  ) {
    if (is(dbTable, SQLiteView)) {
      this.name = getViewConfig(dbTable).name;
      this.dbColumns = getViewSelectedFields(dbTable) as Columns;
    } else {
      this.name = getTableConfig(dbTable).name;
      this.dbColumns = getTableColumns(dbTable);
    }
    this.columns = Object.keys(this.dbColumns);
    this.query = new Query(this.dbColumns);
  }

  /**
   * Find all rows matching the filter, without pagination or sorting.
   * @param filter - partial row to match on.
   * @returns matching rows, unordered and unpaginated.
   */
  find(filter: Partial<InferSelectModel<T>>): InferSelectModel<T>[] {
    return this.db
      .select()
      .from(this.dbTable)
      .where(and(...this.query.equalityConditions(filter)))
      .all();
  }

  /**
   * Paginated, filtered, sortable listing.
   * @param options - filter/search/excludeIds plus required sort, 1-based page, and page size.
   * @param knownTotal - number of rows matching the same filter, when the caller already has it; skips the count.
   * @returns items for the requested page, total matching rows, and total page count.
   */
  list(options: ListOptions<InferSelectModel<T>>, knownTotal?: number): ListResult<InferSelectModel<T>> {
    const where = this.query.whereFromFilter(options);
    const total = knownTotal ?? this.countRows(where);
    const items = this.db
      .select()
      .from(this.dbTable)
      .where(where)
      .orderBy(...this.query.orderByClauses(options.sort))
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
   * All rows matching the selection, in the given sort order, unpaginated.
   * @param options - selection (ids or filter) and required sort.
   * @returns every matching row.
   */
  export(options: ExportOptions<InferSelectModel<T>>): InferSelectModel<T>[] {
    return this.db
      .select()
      .from(this.dbTable)
      .where(this.query.whereFromSelection(options.selection))
      .orderBy(...this.query.orderByClauses(options.sort))
      .all();
  }

  /**
   * Sums one column per group of matching rows.
   * @param options - filter, the column to sum, the columns to group by, and optional date columns whose year/month also group.
   * @returns one row per group: its `groupBy` values, `year`/`month` when grouped, `sum` (`null` when every value
   * is empty), total matching row `count`, and non-null `filled` count, unordered.
   */
  sum<K extends keyof InferSelectModel<T>>(
    options: SumOptions<InferSelectModel<T>, K>,
  ): SumRow<InferSelectModel<T>, K>[] {
    const groups: (SQLiteColumn | SQL)[] = options.groupBy.map((key) => this.dbColumns[key as string] as SQLiteColumn);
    const fields: Record<string, SQLiteColumn | SQL> = Object.fromEntries(
      groups.map((c, i) => [options.groupBy[i], c]),
    );
    if (options.yearOf !== undefined) {
      const year = sql<number>`cast(substr(${this.dbColumns[options.yearOf as string]}, 1, 4) as integer)`;
      groups.push(year);
      fields.year = year;
    }
    if (options.monthOf !== undefined) {
      const month = sql<number>`cast(substr(${this.dbColumns[options.monthOf as string]}, 6, 2) as integer)`;
      groups.push(month);
      fields.month = month;
    }
    const column = this.dbColumns[options.column as string] as SQLiteColumn;
    const total = sql<number | null>`sum(${column})`;
    return this.db
      .select({ ...fields, sum: total, count: count(), filled: count(column) })
      .from(this.dbTable)
      .where(this.query.whereFromFilter(options))
      .groupBy(...groups)
      .all();
  }

  /**
   * Sums one column over all matching rows, in one pass.
   * @param options - filter, and the column to sum.
   * @returns the sum (0 when every value is empty), the number of matching rows, and how many of them have a value.
   */
  totals(options: FilterOptions<InferSelectModel<T>> & { column: keyof InferSelectModel<T> }): Totals {
    const column = this.dbColumns[options.column as string] as SQLiteColumn;
    const [row] = this.db
      .select({ sum: sql<number>`coalesce(sum(${column}), 0)`, count: count(), filled: count(column) })
      .from(this.dbTable)
      .where(this.query.whereFromFilter(options))
      .all();
    return row;
  }

  /**
   * The columns with a value in at least one matching row, counted in one pass.
   * @param options - filter.
   * @returns the columns, in column order.
   */
  filled(options: FilterOptions<InferSelectModel<T>>): (keyof InferSelectModel<T>)[] {
    if (this.columns.length === 0) return [];
    const counts = Object.fromEntries(
      this.columns.map((key) => [key, count(this.dbColumns[key as string] as SQLiteColumn)]),
    );
    const [row] = this.db.select(counts).from(this.dbTable).where(this.query.whereFromFilter(options)).all();
    return this.columns.filter((key) => (row as Record<string, number>)[key as string] > 0);
  }

  /**
   * Smallest value of a column.
   * @param column - column to read.
   * @returns the smallest value, or `null` when there are no rows.
   */
  min<K extends keyof InferSelectModel<T>>(column: K): InferSelectModel<T>[K] | null {
    const [{ value }] = this.db
      .select({ value: min(this.dbColumns[column as string] as SQLiteColumn) })
      .from(this.dbTable)
      .all();
    return value as InferSelectModel<T>[K] | null;
  }

  /**
   * Largest value of a column.
   * @param column - column to read.
   * @returns the largest value, or `null` when there are no rows.
   */
  max<K extends keyof InferSelectModel<T>>(column: K): InferSelectModel<T>[K] | null {
    const [{ value }] = this.db
      .select({ value: max(this.dbColumns[column as string] as SQLiteColumn) })
      .from(this.dbTable)
      .all();
    return value as InferSelectModel<T>[K] | null;
  }

  /**
   * Distinct years of a `YYYY-MM-DD` text column.
   * @param column - date column.
   * @returns the years, ascending.
   */
  years(column: keyof InferSelectModel<T>): number[] {
    const year = sql<string>`substr(${this.dbColumns[column as string]}, 1, 4)`;
    return this.db
      .selectDistinct({ year })
      .from(this.dbTable)
      .orderBy(year)
      .all()
      .map((r) => Number(r.year));
  }

  /**
   * Distinct combinations of the given columns' values.
   * @param columns - columns to read.
   * @returns one row per combination, unordered.
   */
  distinct<K extends keyof InferSelectModel<T>>(
    columns: readonly K[],
    options: FilterOptions<InferSelectModel<T>> = {},
  ): Pick<InferSelectModel<T>, K>[] {
    const fields = Object.fromEntries(columns.map((c) => [c, this.dbColumns[c as string] as SQLiteColumn]));
    return this.db.selectDistinct(fields).from(this.dbTable).where(this.query.whereFromFilter(options)).all();
  }

  /**
   * Runs a COUNT(*) with the given WHERE clause.
   * @param where - pre-built SQL condition, or undefined for no filtering.
   * @returns total matching rows.
   */
  private countRows(where: SQL | undefined): number {
    const [{ total }] = this.db.select({ total: count() }).from(this.dbTable).where(where).all();
    return total;
  }
}

/** Reads and writes of a table, with its unique groups and the foreign keys that block deletes. */
export class DrizzleRepository<T extends TableSource>
  extends DrizzleReadRepository<T>
  implements Repository<InferSelectModel<T>, InferInsertModel<T>>
{
  /** Foreign keys of other tables that point at this table and block deleting a row they reference. */
  private readonly blockingReferences: readonly Reference[];
  private readonly uniqueGroups: readonly (readonly string[])[];
  /** Columns that make up a row's content: everything except the `baseTable` system columns. */
  private readonly contentColumns: readonly string[];
  /** The source as a plain table type, which drizzle's write builders accept. */
  private readonly table: SQLiteTable;
  /** `replace`'s statement, prepared on its first call. */
  private _replaceStatement?: SQLitePreparedQuery<PreparedQueryConfig>;
  /** `updateStatement`'s statements by their comma-joined patched columns, each prepared on its first call. */
  private readonly _updateStatements = new Map<string, PreparedWrite>();
  /** `insertNew`'s statement and the columns it takes, prepared on its first call. */
  private _insertNewStatement?: PreparedWrite;

  /**
   * @param db - open connection that runs the queries: the app's database file, or an in-memory one in tests.
   * @param dbTable - definition of the table or view (e.g. `categories`); it holds no data.
   */
  constructor(db: DrizzleDB, dbTable: T) {
    super(db, dbTable);
    this.table = dbTable;
    this.uniqueGroups = readUniqueGroups(dbTable);
    this.blockingReferences = readBlockingReferences(dbTable);
    this.contentColumns = this.columns.filter(
      (c) => !(baseColumns as readonly string[]).includes(c as string),
    ) as string[];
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
            .values(part as SQLiteTable['$inferInsert'][])
            .returning()
            .all() as InferSelectModel<T>[],
      );
      return { inserted, duplicates: [...duplicates, ...conflicts.map((c) => c.row)] };
    });
  }

  /**
   * Insert the rows whose unique keys are free; a row whose key is stored or repeats an earlier row of the batch is skipped.
   * Unlike `insert`, it does not look existing rows up first, so it cannot report which rows were skipped.
   * All rows go through one prepared statement inside one transaction, which skips drizzle's per-query SQL building.
   * @param rows - rows to insert; DB-generated fields may be omitted and get their column defaults, as with `insert`.
   * @returns the inserted rows with DB-assigned fields populated.
   */
  insertNew(rows: InferInsertModel<T>[]): InferSelectModel<T>[] {
    if (rows.length === 0) return [];
    const { statement, columns } = this.insertNewStatement();
    return this.db.transaction(() =>
      (rows as Record<string, unknown>[]).flatMap(
        (row) =>
          statement.all(
            Object.fromEntries(columns.map(([key, column]) => [key, valueOrDefault(row[key], column)])),
          ) as InferSelectModel<T>[],
      ),
    );
  }

  /**
   * Prepares `insertNew`'s statement once: an insert of every column but those with an SQL default, which the DB
   * fills, that skips a row on any unique conflict and returns the inserted row.
   * @returns the prepared statement, which takes a value for each of `columns` by its key, and those columns.
   */
  private insertNewStatement(): PreparedWrite {
    if (this._insertNewStatement) return this._insertNewStatement;
    const columns = (Object.entries(this.dbColumns) as [string, SQLiteColumn][]).filter(
      ([, column]) => !isSQLWrapper(column.default),
    );
    refuseWrongNulls(this.name, columns);
    const values = Object.fromEntries(columns.map(([key]) => [key, placeholder(key)]));
    const statement = this.db
      .insert(this.table)
      .values(values as SQLiteTable['$inferInsert'])
      .onConflictDoNothing()
      .returning()
      .prepare();
    this._insertNewStatement = { statement, columns };
    return this._insertNewStatement;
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
      // A conflict overwrites the existing row that holds its key.
      const updated: InferSelectModel<T>[] = [];
      for (const { row, current } of conflicts) {
        const result = this.updateById((current as { id: number }).id, row);
        if (result.duplicated) duplicates.push(row);
        else updated.push(...result.updated);
      }
      // insert re-checks fresh rows against what the updates just wrote.
      const { inserted, duplicates: insertDuplicates } = this.insert(fresh);
      return { inserted, updated, duplicates: [...duplicates, ...insertDuplicates] };
    });
  }

  /**
   * Writes rows, overwriting the existing row that holds a row's key in the first unique group.
   * Unlike `upsert`, it does not look rows up first, so it cannot tell inserted from overwritten rows; use it for rows
   * the app derives and rewrites itself. All rows go through one prepared statement inside one transaction, which
   * skips drizzle's per-query SQL building that dominates large writes.
   * @param rows - complete rows: an omitted field is written as `null` (an omitted `id` is assigned by the DB), and
   * column defaults are not applied.
   */
  replace(rows: InferInsertModel<T>[]): void {
    if (rows.length === 0) return;
    const statement = this.replaceStatement();
    const keys = Object.keys(this.dbColumns);
    this.db.transaction(() => {
      for (const row of rows as Record<string, unknown>[]) {
        statement.run(Object.fromEntries(keys.map((key) => [key, row[key] ?? null])));
      }
    });
  }

  /**
   * Prepares `replace`'s statement once: an insert of every column that, on a conflict in the first unique group,
   * overwrites every column but the id and the key.
   * @returns the prepared statement, which takes a value for every column by its key.
   */
  private replaceStatement(): SQLitePreparedQuery<PreparedQueryConfig> {
    if (this._replaceStatement) return this._replaceStatement;
    const group = this.uniqueGroups[0];
    if (!group) throw new Error(`replace needs a unique key on ${this.name}`);
    const columns = Object.entries(this.dbColumns) as [string, SQLiteColumn][];
    refuseWrongNulls(this.name, columns);
    const target = group.map((c) => this.dbColumns[c] as SQLiteColumn);
    // Every column but the id and the key takes the new row's value.
    const set = Object.fromEntries(
      columns
        .filter(([key]) => key !== 'id' && !group.includes(key))
        .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
    );
    const values = Object.fromEntries(columns.map(([key]) => [key, placeholder(key)]));
    this._replaceStatement = this.db
      .insert(this.table)
      .values(values as SQLiteTable['$inferInsert'])
      .onConflictDoUpdate({ target, set })
      .prepare();
    return this._replaceStatement;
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

    const where = this.query.whereFromSelection(selection);
    try {
      const updated = this.db
        .update(this.table)
        .set(patch as Partial<SQLiteTable['$inferInsert']>)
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
   * Update one row by id, like `update([id], patch)` but through a prepared statement per set of patched columns,
   * which skips drizzle's per-query SQL building when many rows are updated one by one.
   * @param id - id of the row.
   * @param patch - partial row; undefined fields are ignored.
   * @returns see `update`.
   */
  private updateById(id: number, patch: Record<string, unknown>): UpdateResult<InferSelectModel<T>> {
    const keys = Object.keys(this.dbColumns).filter((key) => patch[key] !== undefined);
    if (keys.length === 0) return { updated: [], duplicated: false };
    const { statement, columns } = this.updateStatement(keys);
    const values = Object.fromEntries(
      columns.map(([key, column]) => [key, keys.includes(key) ? patch[key] : (column.onUpdateFn?.() ?? null)]),
    );
    try {
      const updated = statement.all({ ...values, [ID_PLACEHOLDER]: id }) as InferSelectModel<T>[];
      return { updated, duplicated: false };
    } catch (err) {
      if (isUniqueViolation(err)) return { updated: [], duplicated: true };
      throw err;
    }
  }

  /**
   * Prepares, once per set of patched columns, an update by id of those columns and of every `$onUpdate` column,
   * returning the updated row. `$onUpdate` columns take a placeholder too, since drizzle would otherwise compute
   * their value once, when the statement is prepared.
   * @param keys - patched columns.
   * @returns the prepared statement, which takes a value for each of `columns` by its key and the id, and those columns.
   */
  private updateStatement(keys: string[]): PreparedWrite {
    const cacheKey = keys.join(',');
    const cached = this._updateStatements.get(cacheKey);
    if (cached) return cached;
    const columns = (Object.entries(this.dbColumns) as [string, SQLiteColumn][]).filter(
      ([key, column]) => keys.includes(key) || column.onUpdateFn !== undefined,
    );
    refuseWrongNulls(this.name, columns);
    const set = Object.fromEntries(columns.map(([key]) => [key, placeholder(key)]));
    const statement = this.db
      .update(this.table)
      .set(set as Partial<SQLiteTable['$inferInsert']>)
      .where(eq(this.dbColumns.id as SQLiteColumn, placeholder(ID_PLACEHOLDER)))
      .returning()
      .prepare();
    const prepared = { statement, columns };
    this._updateStatements.set(cacheKey, prepared);
    return prepared;
  }

  /**
   * Deletes the selected rows, except rows that another table still references through a foreign key without
   * `ON DELETE CASCADE`; those are kept and reported.
   * @param selection - explicit list of ids, or a filter describing which rows to match.
   * @returns the deleted rows, and the kept rows with the table that references each.
   */
  delete(selection: Selection<InferSelectModel<T>>): DeleteResult<InferSelectModel<T>> {
    if (isEmptyIdList(selection)) return { deleted: [], blocked: [] };
    const where = this.query.whereFromSelection(selection);
    if (this.blockingReferences.length === 0) {
      return { deleted: this.db.delete(this.table).where(where).returning().all(), blocked: [] };
    }
    return this.db.transaction(() => {
      const rows = this.db.select().from(this.table).where(where).all() as InferSelectModel<T>[];
      const blocked = this.referencedRows(rows);
      const blockedIds = new Set(blocked.map((b) => (b.row as { id: number }).id));
      const ids = rows.map((r) => (r as { id: number }).id).filter((id) => !blockedIds.has(id));
      const deleted = chunks(ids, CHUNK_SIZE).flatMap(
        (part) =>
          this.db.delete(this.table).where(this.query.whereFromIds(part)).returning().all() as InferSelectModel<T>[],
      );
      return { deleted, blocked };
    });
  }

  relations(id: number): Relation[] {
    const row = this.db
      .select()
      .from(this.table)
      .where(eq(this.dbColumns.id as SQLiteColumn, id))
      .get();
    if (!row) return [];
    // A table may point at this one through several columns: a row is counted once, whichever of them matches.
    const columnsOf = new Map<string, typeof this.blockingReferences>();
    for (const ref of this.blockingReferences)
      columnsOf.set(ref.tableName, [...(columnsOf.get(ref.tableName) ?? []), ref]);
    const byTable = new Map<string, Relation>();
    for (const [tableName, refs] of columnsOf) {
      const { table } = refs[0];
      const currency = getTableColumns(table).original_currency as SQLiteColumn | undefined;
      const rows = this.db
        .select({ currency: currency ?? sql<string>`''`, count: count() })
        .from(table)
        .where(or(...refs.map((ref) => eq(ref.column, row[ref.target]))))
        .groupBy(currency ?? sql`1`)
        .all();
      byTable.set(tableName, {
        table: tableName,
        count: rows.reduce((sum, r) => sum + r.count, 0),
        currencies: [...new Set(rows.map((r) => String(r.currency)).filter(Boolean))],
      });
    }
    return [...byTable.values()]
      .filter((relation) => relation.count > 0)
      .map((relation) => ({ ...relation, currencies: relation.currencies.sort() }))
      .sort((a, b) => a.table.localeCompare(b.table));
  }

  /**
   * Rows that some other table still references, each with the first referencing table found.
   * @param rows - candidate rows of this table.
   * @returns referenced rows, in input order.
   */
  private referencedRows(rows: InferSelectModel<T>[]): { row: InferSelectModel<T>; referencedBy: string }[] {
    const referencedBy = new Map<InferSelectModel<T>, string>();
    for (const ref of this.blockingReferences) {
      const byValue = new Map<unknown, InferSelectModel<T>[]>();
      for (const row of rows) {
        if (referencedBy.has(row)) continue;
        const value = (row as Record<string, unknown>)[ref.target];
        byValue.set(value, [...(byValue.get(value) ?? []), row]);
      }
      for (const part of chunks([...byValue.keys()], CHUNK_SIZE)) {
        const used = this.db
          .selectDistinct({ value: ref.column })
          .from(ref.table)
          .where(inArray(ref.column, part))
          .all();
        for (const { value } of used) for (const row of byValue.get(value) ?? []) referencedBy.set(row, ref.tableName);
      }
    }
    return rows.filter((r) => referencedBy.has(r)).map((row) => ({ row, referencedBy: referencedBy.get(row)! }));
  }

  /**
   * Split rows by whether their unique keys are free, already taken with the same content, or taken with different content.
   * Defaults are applied before key comparison. Each row is checked against the batch first, then against the DB,
   * so only one row per key is kept and the three lists never overlap.
   * @param rows - candidate rows in input order.
   * @returns `fresh` rows (safe to insert); `duplicates` repeating a key seen earlier in the batch, matching an existing row's content,
   * or clashing on a unique group other than the first; and `conflicts` whose first-group key exists in the DB with different content,
   * each with the `current` DB row that holds the key.
   */
  private deduplicate<R extends Record<string, unknown>>(rows: R[]): DeduplicateResult<R, InferSelectModel<T>> {
    if (this.uniqueGroups.length === 0 || rows.length === 0) {
      return { fresh: rows, duplicates: [], conflicts: [] };
    }

    const resolved = rows.map((r) => this.resolveDefaults(r));
    const existing = this.findByKeys(resolved);

    const fresh: R[] = [];
    const duplicates: R[] = [];
    const conflicts: { row: R; current: InferSelectModel<T> }[] = [];
    const seenInBatch = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const keys = this.uniqueGroups.flatMap((_, groupIndex) => this.keyOf(resolved[i], groupIndex) ?? []);
      if (keys.some((k) => seenInBatch.has(k))) {
        duplicates.push(rows[i]);
        continue;
      }
      // Claim the keys for DB matches too, so a later repeat of an existing key counts as a batch duplicate.
      for (const k of keys) seenInBatch.add(k);
      if (!keys.some((k) => existing.has(k))) {
        fresh.push(rows[i]);
        continue;
      }
      // Only a first-group match with different content can be overwritten; anything else is a duplicate.
      const firstKey = this.keyOf(resolved[i], 0);
      const current = firstKey === undefined ? undefined : existing.get(firstKey);
      if (current && !this.sameContent(rows[i], current)) {
        conflicts.push({ row: rows[i], current });
      } else duplicates.push(rows[i]);
    }

    return { fresh, duplicates, conflicts };
  }

  /**
   * Existing DB rows that hold any unique-group key of the given rows, in chunks to stay within SQLite's limits.
   * @param rows - rows with defaults resolved.
   * @returns existing rows by key; a row matching several groups is stored under each of its keys.
   */
  private findByKeys(rows: Record<string, unknown>[]): Map<string, InferSelectModel<T>> {
    const existing = new Map<string, InferSelectModel<T>>();
    this.uniqueGroups.forEach((group, groupIndex) => {
      // One row per distinct key, so each key is looked up once.
      const byKey = new Map<string, Record<string, unknown>>();
      for (const r of rows) {
        const key = this.keyOf(r, groupIndex);
        if (key !== undefined && !byKey.has(key)) byKey.set(key, r);
      }
      for (const part of chunks([...byKey.values()], CHUNK_SIZE)) {
        const where = or(...part.map((r) => and(...group.map((c) => eq(this.dbColumns[c], r[c])))));
        const found = this.db.select().from(this.table).where(where).all() as InferSelectModel<T>[];
        for (const row of found) existing.set(this.keyOf(row, groupIndex)!, row);
      }
    });
    return existing;
  }

  /**
   * String key of a row's values in one unique group, for lookups in a `Set` or `Map`.
   * The group index prefix keeps keys of different groups apart.
   *
   * Examples, with `uniqueGroups = [['code', 'date'], ['name']]`
   * and `row = { code: 'EUR', date: '2024-01-01', name: 'Euro', rate: 1.2 }`:
   * - `keyOf(row, 0)` → `'0:["EUR","2024-01-01"]'`
   * - `keyOf(row, 1)` → `'1:["Euro"]'`
   * - `keyOf({ code: 'EUR', rate: 1.2 }, 0)` → `undefined` (`date` is unset)
   * - `keyOf({ code: null, date: '2024-01-01' }, 0)` → `undefined` (`code` is null)
   *
   * @param row - row with defaults resolved, or a DB row.
   * @param groupIndex - index into `uniqueGroups`.
   * @returns the key, or undefined when the row leaves a column of the group unset or null.
   */
  private keyOf(row: Record<string, unknown>, groupIndex: number): string | undefined {
    const group = this.uniqueGroups[groupIndex];
    // A null never clashes in a unique index, so a row with one has no key.
    if (group.some((c) => row[c] === undefined || row[c] === null)) return undefined;
    return `${groupIndex}:${JSON.stringify(group.map((c) => row[c]))}`;
  }

  /**
   * Returns a copy of `row` with literal column defaults filled in for any undefined values.
   * Only fixed defaults are applied; computed ones (auto-increment id, sql now(), randomUUID) are left undefined.
   * @param row - candidate values.
   * @returns a new row with defaults applied where possible.
   */
  private resolveDefaults(row: Record<string, unknown>): Record<string, unknown> {
    const resolved: Record<string, unknown> = { ...row };
    for (const [name, col] of Object.entries(this.dbColumns as Record<string, { default?: unknown }>)) {
      if (resolved[name] !== undefined) continue;
      const def = col?.default;
      if (def !== undefined && !isSQLWrapper(def)) resolved[name] = def;
    }
    return resolved;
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
}

/** Rows per SQL statement. Keeps OR chains under SQLite's expression depth limit (1000) and parameters under its variable limit (32766). */
const CHUNK_SIZE = 500;

/** Placeholder name of the id in `updateById`'s statements; not a column key, so it cannot clash with a set value. */
const ID_PLACEHOLDER = '__id';

/**
 * Value a prepared insert writes for a column, filling an omitted one as drizzle's insert does: the `$defaultFn`,
 * else the literal default, else the `$onUpdate` function, else `null` (an omitted `id` is then assigned by the DB).
 * @param value - the row's value, undefined when omitted.
 * @param column - the column it is written to.
 * @returns the value to bind.
 */
function valueOrDefault(value: unknown, column: SQLiteColumn): unknown {
  if (value !== undefined) return value;
  if (column.defaultFn) return column.defaultFn();
  if (column.default !== undefined) return column.default;
  return column.onUpdateFn?.() ?? null;
}

/**
 * Refuses a prepared write of a column whose `null` it would store wrongly: drizzle encodes the value of a placeholder
 * without looking for `null`, so a boolean gets `false` (https://github.com/drizzle-team/drizzle-orm/issues/6525) and
 * JSON the text `null`. The column is refused whatever its value is, so it shows before the first `null`.
 * @param table - the name of the table.
 * @param columns - the columns the statement takes by placeholders.
 */
function refuseWrongNulls(table: string, columns: [string, SQLiteColumn][]): void {
  for (const [, column] of columns)
    if (!column.notNull && (column.dataType === 'boolean' || column.dataType === 'json'))
      throw new Error(
        `A prepared write cannot take ${table}.${column.name}: drizzle would store a null of this ${column.dataType} column as ${column.dataType === 'json' ? "the text 'null'" : 'false'}. Make the column not null, or write it by insert or update.`,
      );
}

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
function readUniqueGroups(table: SQLiteTable): readonly (readonly string[])[] {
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

/**
 * Foreign keys, across every table in the schema, that point at `table` and block deleting a referenced row:
 * every action except `cascade` and `set null`.
 * @param table - drizzle table.
 * @returns one entry per referencing column.
 */
function readBlockingReferences(table: SQLiteTable): Reference[] {
  const refs: Reference[] = [];
  for (const other of Object.values(schema)) {
    if (!is(other, SQLiteTable)) continue;
    const config = getTableConfig(other);
    for (const fk of config.foreignKeys) {
      if (fk.onDelete === 'cascade' || fk.onDelete === 'set null') continue;
      const { columns, foreignColumns, foreignTable } = fk.reference();
      if (foreignTable !== table) continue;
      columns.forEach((column, i) =>
        refs.push({ table: other, tableName: config.name, column, target: foreignColumns[i].name }),
      );
    }
  }
  return refs;
}
