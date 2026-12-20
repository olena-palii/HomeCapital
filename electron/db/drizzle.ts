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

export type ReadSource = (SQLiteTable | SQLiteView) & { id: AnyColumn };

export type TableSource = SQLiteTable & { id: AnyColumn };

type InferSelectModel<T extends ReadSource> = T['$inferSelect'];
type InferInsertModel<T extends TableSource> = T['$inferInsert'];

type ForeignKeyOfOtherTable = { table: SQLiteTable; tableName: string; column: SQLiteColumn; target: string };
type DeduplicateResult<R, TRow> = { fresh: R[]; duplicates: R[]; conflicts: { row: R; current: TRow }[] };

type PreparedWrite = {
  statement: SQLitePreparedQuery<PreparedQueryConfig>;
  columnsTakenByKey: [string, SQLiteColumn][];
};

export class DrizzleReadRepository<T extends ReadSource> implements ReadRepository<InferSelectModel<T>> {
  readonly name: string;
  readonly columns: readonly (keyof InferSelectModel<T>)[];
  protected readonly dbColumns: Columns;
  protected readonly query: Query;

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

  find(filter: Partial<InferSelectModel<T>>): InferSelectModel<T>[] {
    return this.db
      .select()
      .from(this.dbTable)
      .where(and(...this.query.equalityConditions(filter)))
      .all();
  }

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

  export(options: ExportOptions<InferSelectModel<T>>): InferSelectModel<T>[] {
    return this.db
      .select()
      .from(this.dbTable)
      .where(this.query.whereFromSelection(options.selection))
      .orderBy(...this.query.orderByClauses(options.sort))
      .all();
  }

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

  totals(options: FilterOptions<InferSelectModel<T>> & { column: keyof InferSelectModel<T> }): Totals {
    const column = this.dbColumns[options.column as string] as SQLiteColumn;
    const [row] = this.db
      .select({ sum: sql<number>`coalesce(sum(${column}), 0)`, count: count(), filled: count(column) })
      .from(this.dbTable)
      .where(this.query.whereFromFilter(options))
      .all();
    return row;
  }

  filled(options: FilterOptions<InferSelectModel<T>>): (keyof InferSelectModel<T>)[] {
    if (this.columns.length === 0) return [];
    const counts = Object.fromEntries(
      this.columns.map((key) => [key, count(this.dbColumns[key as string] as SQLiteColumn)]),
    );
    const [row] = this.db.select(counts).from(this.dbTable).where(this.query.whereFromFilter(options)).all();
    return this.columns.filter((key) => (row as Record<string, number>)[key as string] > 0);
  }

  min<K extends keyof InferSelectModel<T>>(column: K): InferSelectModel<T>[K] | null {
    const [{ value }] = this.db
      .select({ value: min(this.dbColumns[column as string] as SQLiteColumn) })
      .from(this.dbTable)
      .all();
    return value as InferSelectModel<T>[K] | null;
  }

  max<K extends keyof InferSelectModel<T>>(column: K): InferSelectModel<T>[K] | null {
    const [{ value }] = this.db
      .select({ value: max(this.dbColumns[column as string] as SQLiteColumn) })
      .from(this.dbTable)
      .all();
    return value as InferSelectModel<T>[K] | null;
  }

  years(column: keyof InferSelectModel<T>): number[] {
    const year = sql<string>`substr(${this.dbColumns[column as string]}, 1, 4)`;
    return this.db
      .selectDistinct({ year })
      .from(this.dbTable)
      .orderBy(year)
      .all()
      .map((r) => Number(r.year));
  }

  distinct<K extends keyof InferSelectModel<T>>(
    columns: readonly K[],
    options: FilterOptions<InferSelectModel<T>> = {},
  ): Pick<InferSelectModel<T>, K>[] {
    const fields = Object.fromEntries(columns.map((c) => [c, this.dbColumns[c as string] as SQLiteColumn]));
    return this.db.selectDistinct(fields).from(this.dbTable).where(this.query.whereFromFilter(options)).all();
  }

  private countRows(where: SQL | undefined): number {
    const [{ total }] = this.db.select({ total: count() }).from(this.dbTable).where(where).all();
    return total;
  }
}

export class DrizzleRepository<T extends TableSource>
  extends DrizzleReadRepository<T>
  implements Repository<InferSelectModel<T>, InferInsertModel<T>>
{
  private readonly blockingReferences: readonly ForeignKeyOfOtherTable[];
  private readonly uniqueGroups: readonly (readonly string[])[];
  private readonly contentColumns: readonly string[];
  private readonly tableForWriteBuilders: SQLiteTable;
  private _replaceStatement?: SQLitePreparedQuery<PreparedQueryConfig>;
  private readonly _updateStatements = new Map<string, PreparedWrite>();
  private _insertNewStatement?: PreparedWrite;

  constructor(db: DrizzleDB, dbTable: T) {
    super(db, dbTable);
    this.tableForWriteBuilders = dbTable;
    this.uniqueGroups = readUniqueGroups(dbTable);
    this.blockingReferences = readBlockingReferences(dbTable);
    this.contentColumns = this.columns.filter(
      (c) => !(baseColumns as readonly string[]).includes(c as string),
    ) as string[];
  }

  insert(rows: InferInsertModel<T>[]): InsertResult<InferSelectModel<T>, InferInsertModel<T>> {
    if (rows.length === 0) return { inserted: [], duplicates: [] };
    return this.allOrNothingOrSavepointOfRunning(() => {
      const { fresh, duplicates, conflicts } = this.deduplicate(rows);
      const inserted = chunks(fresh, ROWS_PER_STATEMENT_UNDER_SQLITE_LIMITS).flatMap(
        (part) =>
          this.db
            .insert(this.tableForWriteBuilders)
            .values(part as SQLiteTable['$inferInsert'][])
            .returning()
            .all() as InferSelectModel<T>[],
      );
      return { inserted, duplicates: [...duplicates, ...conflicts.map((c) => c.row)] };
    });
  }

  insertNew(rows: InferInsertModel<T>[]): InferSelectModel<T>[] {
    if (rows.length === 0) return [];
    const { statement, columnsTakenByKey: columns } = this.insertNewStatement();
    return this.db.transaction(() =>
      (rows as Record<string, unknown>[]).flatMap(
        (row) =>
          statement.all(
            Object.fromEntries(
              columns.map(([key, column]) => [key, valueOrDefaultAsDrizzleInsertFillsIt(row[key], column)]),
            ),
          ) as InferSelectModel<T>[],
      ),
    );
  }

  private insertNewStatement(): PreparedWrite {
    if (this._insertNewStatement) return this._insertNewStatement;
    const columns = (Object.entries(this.dbColumns) as [string, SQLiteColumn][]).filter(
      ([, column]) => !isSQLWrapper(column.default),
    );
    refuseColumnsWhoseNullDrizzlePlaceholdersStoreWrongly(this.name, columns);
    const values = Object.fromEntries(columns.map(([key]) => [key, placeholder(key)]));
    const statement = this.db
      .insert(this.tableForWriteBuilders)
      .values(values as SQLiteTable['$inferInsert'])
      .onConflictDoNothing()
      .returning()
      .prepare();
    this._insertNewStatement = { statement, columnsTakenByKey: columns };
    return this._insertNewStatement;
  }

  upsert(rows: InferInsertModel<T>[]): UpsertResult<InferSelectModel<T>, InferInsertModel<T>> {
    if (rows.length === 0) return { inserted: [], updated: [], duplicates: [] };
    return this.allOrNothingOrSavepointOfRunning(() => {
      const { fresh, duplicates, conflicts } = this.deduplicate(rows);
      const updated: InferSelectModel<T>[] = [];
      for (const { row, current: rowHoldingItsKey } of conflicts) {
        const result = this.updateById((rowHoldingItsKey as { id: number }).id, row);
        if (result.duplicated) duplicates.push(row);
        else updated.push(...result.updated);
      }
      const freshRecheckedAgainstTheUpdates = this.insert(fresh);
      const { inserted, duplicates: insertDuplicates } = freshRecheckedAgainstTheUpdates;
      return { inserted, updated, duplicates: [...duplicates, ...insertDuplicates] };
    });
  }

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

  private replaceStatement(): SQLitePreparedQuery<PreparedQueryConfig> {
    if (this._replaceStatement) return this._replaceStatement;
    const group = this.uniqueGroups[0];
    if (!group) throw new Error(`replace needs a unique key on ${this.name}`);
    const columns = Object.entries(this.dbColumns) as [string, SQLiteColumn][];
    refuseColumnsWhoseNullDrizzlePlaceholdersStoreWrongly(this.name, columns);
    const target = group.map((c) => this.dbColumns[c] as SQLiteColumn);
    const everyColumnButIdAndKeyTakesNewValue = Object.fromEntries(
      columns
        .filter(([key]) => key !== 'id' && !group.includes(key))
        .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
    );
    const values = Object.fromEntries(columns.map(([key]) => [key, placeholder(key)]));
    this._replaceStatement = this.db
      .insert(this.tableForWriteBuilders)
      .values(values as SQLiteTable['$inferInsert'])
      .onConflictDoUpdate({ target, set: everyColumnButIdAndKeyTakesNewValue })
      .prepare();
    return this._replaceStatement;
  }

  update(
    selection: Selection<InferSelectModel<T>>,
    patch: Partial<InferInsertModel<T>>,
  ): UpdateResult<InferSelectModel<T>> {
    if (isEmptyIdList(selection)) return { updated: [], duplicated: false };
    if (!hasDefinedValues(patch)) return { updated: [], duplicated: false };

    const where = this.query.whereFromSelection(selection);
    try {
      const updated = this.db
        .update(this.tableForWriteBuilders)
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

  private updateById(id: number, patch: Record<string, unknown>): UpdateResult<InferSelectModel<T>> {
    const keys = Object.keys(this.dbColumns).filter((key) => patch[key] !== undefined);
    if (keys.length === 0) return { updated: [], duplicated: false };
    const { statement, columnsTakenByKey: columns } = this.updateStatement(keys);
    const values = Object.fromEntries(
      columns.map(([key, column]) => [key, keys.includes(key) ? patch[key] : (column.onUpdateFn?.() ?? null)]),
    );
    try {
      const updated = statement.all({ ...values, [ID_PLACEHOLDER_NOT_A_COLUMN_KEY]: id }) as InferSelectModel<T>[];
      return { updated, duplicated: false };
    } catch (err) {
      if (isUniqueViolation(err)) return { updated: [], duplicated: true };
      throw err;
    }
  }

  private updateStatement(keys: string[]): PreparedWrite {
    const cacheKey = keys.join(',');
    const cached = this._updateStatements.get(cacheKey);
    if (cached) return cached;
    const onUpdateEvaluatedPerRunNotOnceWhenPrepared = (column: SQLiteColumn) => column.onUpdateFn !== undefined;
    const columns = (Object.entries(this.dbColumns) as [string, SQLiteColumn][]).filter(
      ([key, column]) => keys.includes(key) || onUpdateEvaluatedPerRunNotOnceWhenPrepared(column),
    );
    refuseColumnsWhoseNullDrizzlePlaceholdersStoreWrongly(this.name, columns);
    const set = Object.fromEntries(columns.map(([key]) => [key, placeholder(key)]));
    const statement = this.db
      .update(this.tableForWriteBuilders)
      .set(set as Partial<SQLiteTable['$inferInsert']>)
      .where(eq(this.dbColumns.id as SQLiteColumn, placeholder(ID_PLACEHOLDER_NOT_A_COLUMN_KEY)))
      .returning()
      .prepare();
    const prepared = { statement, columnsTakenByKey: columns };
    this._updateStatements.set(cacheKey, prepared);
    return prepared;
  }

  delete(selection: Selection<InferSelectModel<T>>): DeleteResult<InferSelectModel<T>> {
    if (isEmptyIdList(selection)) return { deleted: [], blocked: [] };
    const where = this.query.whereFromSelection(selection);
    if (this.blockingReferences.length === 0) {
      return { deleted: this.db.delete(this.tableForWriteBuilders).where(where).returning().all(), blocked: [] };
    }
    return this.db.transaction(() => {
      const rows = this.db.select().from(this.tableForWriteBuilders).where(where).all() as InferSelectModel<T>[];
      const blocked = this.referencedRows(rows);
      const blockedIds = new Set(blocked.map((b) => (b.row as { id: number }).id));
      const ids = rows.map((r) => (r as { id: number }).id).filter((id) => !blockedIds.has(id));
      const deleted = chunks(ids, ROWS_PER_STATEMENT_UNDER_SQLITE_LIMITS).flatMap(
        (part) =>
          this.db
            .delete(this.tableForWriteBuilders)
            .where(this.query.whereFromIds(part))
            .returning()
            .all() as InferSelectModel<T>[],
      );
      return { deleted, blocked };
    });
  }

  relations(id: number): Relation[] {
    const row = this.db
      .select()
      .from(this.tableForWriteBuilders)
      .where(eq(this.dbColumns.id as SQLiteColumn, id))
      .get();
    if (!row) return [];
    const referencingColumnsByTable = new Map<string, typeof this.blockingReferences>();
    for (const ref of this.blockingReferences)
      referencingColumnsByTable.set(ref.tableName, [...(referencingColumnsByTable.get(ref.tableName) ?? []), ref]);
    const byTable = new Map<string, Relation>();
    for (const [tableName, refs] of referencingColumnsByTable) {
      const { table } = refs[0];
      const currency = getTableColumns(table).original_currency as SQLiteColumn | undefined;
      const rows = this.db
        .select({ currency: currency ?? sql<string>`''`, count: count() })
        .from(table)
        .where(countedOnceWhicheverColumnMatches(refs, row))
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

  private referencedRows(rows: InferSelectModel<T>[]): { row: InferSelectModel<T>; referencedBy: string }[] {
    const referencedBy = new Map<InferSelectModel<T>, string>();
    for (const ref of this.blockingReferences) {
      const byValue = new Map<unknown, InferSelectModel<T>[]>();
      for (const row of rows) {
        if (referencedBy.has(row)) continue;
        const value = (row as Record<string, unknown>)[ref.target];
        byValue.set(value, [...(byValue.get(value) ?? []), row]);
      }
      for (const part of chunks([...byValue.keys()], ROWS_PER_STATEMENT_UNDER_SQLITE_LIMITS)) {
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

  private allOrNothingOrSavepointOfRunning<R>(work: () => R): R {
    return this.db.transaction(() => work());
  }

  private deduplicate<R extends Record<string, unknown>>(rows: R[]): DeduplicateResult<R, InferSelectModel<T>> {
    if (this.uniqueGroups.length === 0 || rows.length === 0) {
      return { fresh: rows, duplicates: [], conflicts: [] };
    }

    const resolved = rows.map((r) => this.resolveDefaults(r));
    const existing = this.findByKeys(resolved);

    const fresh: R[] = [];
    const duplicates: R[] = [];
    const conflicts: { row: R; current: InferSelectModel<T> }[] = [];
    const keysClaimedInBatchByRowsFreshOrInDb = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const keys = this.uniqueGroups.flatMap((_, groupIndex) => this.keyOf(resolved[i], groupIndex) ?? []);
      if (keys.some((k) => keysClaimedInBatchByRowsFreshOrInDb.has(k))) {
        duplicates.push(rows[i]);
        continue;
      }
      for (const k of keys) keysClaimedInBatchByRowsFreshOrInDb.add(k);
      if (!keys.some((k) => existing.has(k))) {
        fresh.push(rows[i]);
        continue;
      }
      const firstKey = this.keyOf(resolved[i], 0);
      const current = firstKey === undefined ? undefined : existing.get(firstKey);
      const overwritableFirstGroupMatch = current && !this.sameContent(rows[i], current);
      if (overwritableFirstGroupMatch) {
        conflicts.push({ row: rows[i], current });
      } else duplicates.push(rows[i]);
    }

    return { fresh, duplicates, conflicts };
  }

  private findByKeys(rows: Record<string, unknown>[]): Map<string, InferSelectModel<T>> {
    const existing = new Map<string, InferSelectModel<T>>();
    this.uniqueGroups.forEach((group, groupIndex) => {
      const oneRowPerDistinctKey = new Map<string, Record<string, unknown>>();
      for (const r of rows) {
        const key = this.keyOf(r, groupIndex);
        if (key !== undefined && !oneRowPerDistinctKey.has(key)) oneRowPerDistinctKey.set(key, r);
      }
      for (const part of chunks([...oneRowPerDistinctKey.values()], ROWS_PER_STATEMENT_UNDER_SQLITE_LIMITS)) {
        const where = or(...part.map((r) => and(...group.map((c) => eq(this.dbColumns[c], r[c])))));
        const found = this.db.select().from(this.tableForWriteBuilders).where(where).all() as InferSelectModel<T>[];
        for (const row of found) existing.set(this.keyOf(row, groupIndex)!, row);
      }
    });
    return existing;
  }

  private keyOf(row: Record<string, unknown>, groupIndex: number): string | undefined {
    const group = this.uniqueGroups[groupIndex];
    const nullNeverClashesInUniqueIndex = group.some((c) => row[c] === undefined || row[c] === null);
    if (nullNeverClashesInUniqueIndex) return undefined;
    const groupIndexKeepsKeysOfGroupsApart = groupIndex;
    return `${groupIndexKeepsKeysOfGroupsApart}:${JSON.stringify(group.map((c) => row[c]))}`;
  }

  private resolveDefaults(row: Record<string, unknown>): Record<string, unknown> {
    const resolved: Record<string, unknown> = { ...row };
    for (const [name, col] of Object.entries(this.dbColumns as Record<string, { default?: unknown }>)) {
      if (resolved[name] !== undefined) continue;
      const def = col?.default;
      if (def !== undefined && !isSQLWrapper(def)) resolved[name] = def;
    }
    return resolved;
  }

  private sameContent(row: Record<string, unknown>, current: Record<string, unknown>): boolean {
    return this.contentColumns.every((c) => row[c] === undefined || row[c] === current[c]);
  }
}

const ROWS_PER_STATEMENT_UNDER_SQLITE_LIMITS = 500;

const ID_PLACEHOLDER_NOT_A_COLUMN_KEY = '__id';

function valueOrDefaultAsDrizzleInsertFillsIt(value: unknown, column: SQLiteColumn): unknown {
  if (value !== undefined) return value;
  if (column.defaultFn) return column.defaultFn();
  if (column.default !== undefined) return column.default;
  return column.onUpdateFn?.() ?? null;
}

function refuseColumnsWhoseNullDrizzlePlaceholdersStoreWrongly(table: string, columns: [string, SQLiteColumn][]): void {
  for (const [, column] of columns)
    if (!column.notNull && (column.dataType === 'boolean' || column.dataType === 'json'))
      throw new Error(
        `A prepared write cannot take ${table}.${column.name}: drizzle would store a null of this ${column.dataType} column as ${column.dataType === 'json' ? "the text 'null'" : 'false'}. Make the column not null, or write it by insert or update.`,
      );
}

function countedOnceWhicheverColumnMatches(refs: readonly ForeignKeyOfOtherTable[], row: Record<string, unknown>) {
  return or(...refs.map((ref) => eq(ref.column, row[ref.target])));
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function isEmptyIdList<T>(selection: Selection<T>): boolean {
  return Array.isArray(selection) && selection.length === 0;
}

function hasDefinedValues(patch: object): boolean {
  return Object.values(patch).some((v) => v !== undefined);
}

function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: string }).code;
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT_PRIMARYKEY';
}

function readUniqueGroups(table: SQLiteTable): readonly (readonly string[])[] {
  const config = getTableConfig(table);
  const singleColumnUniquesKeptOnColumns = config.columns
    .filter((column) => (column as { isUnique?: boolean }).isUnique)
    .map((column) => [column.name]);
  const compositeUniquesKeptOnTable = (config.uniqueConstraints ?? [])
    .map((uc) => ((uc as { columns?: { name: string }[] }).columns ?? []).map((c) => c.name))
    .filter((names) => names.length > 0);
  return [...singleColumnUniquesKeptOnColumns, ...compositeUniquesKeptOnTable];
}

function readBlockingReferences(table: SQLiteTable): ForeignKeyOfOtherTable[] {
  const refs: ForeignKeyOfOtherTable[] = [];
  for (const other of Object.values(schema)) {
    if (!is(other, SQLiteTable)) continue;
    const config = getTableConfig(other);
    for (const fk of config.foreignKeys) {
      const deleteTakesOrUnlinksReferencingRows = fk.onDelete === 'cascade' || fk.onDelete === 'set null';
      if (deleteTakesOrUnlinksReferencingRows) continue;
      const { columns, foreignColumns, foreignTable } = fk.reference();
      if (foreignTable !== table) continue;
      columns.forEach((column, i) =>
        refs.push({ table: other, tableName: config.name, column, target: foreignColumns[i].name }),
      );
    }
  }
  return refs;
}
