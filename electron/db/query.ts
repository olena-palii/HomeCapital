import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, like, lt, lte, notInArray, or, sql } from 'drizzle-orm';
import type { AnyColumn, SQL } from 'drizzle-orm';
import type { ColumnConditions, FilterOptions, RangeSpec, SearchSpec, Selection, SortSpec } from './repository';

/** Columns of a table or view by property name, as `getTableColumns` returns them. */
export type Columns = Record<string, AnyColumn>;

/** Builds WHERE and ORDER BY clauses over the columns of one table or view. */
export class Query {
  constructor(private readonly columns: Columns) {}

  /**
   * Translates a Selection into a single WHERE clause by dispatching on its shape.
   * @param selection - explicit id list or filter options.
   * @returns the SQL WHERE clause, or undefined if the filter is unconstrained.
   */
  whereFromSelection<T>(selection: Selection<T>): SQL | undefined {
    return Array.isArray(selection) ? this.whereFromIds(selection) : this.whereFromFilter(selection);
  }

  /**
   * Builds an `id IN (...)` condition for an explicit id list.
   * @param ids - ids to match.
   * @returns the SQL condition.
   */
  whereFromIds(ids: number[]): SQL {
    return oneOfValues(this.columns.id, ids);
  }

  /**
   * Combines the conditions on columns, the groups of alternatives, excluded ids, and search into a single
   * AND-joined WHERE clause.
   * @param options - conditions on columns, `anyOf` (groups of OR-joined alternatives), excludeIds, and search.
   * @returns the combined SQL condition, or undefined if nothing constrains.
   */
  whereFromFilter<T>({ anyOf, excludeIds, search, ...own }: FilterOptions<T>): SQL | undefined {
    const conditions: (SQL | undefined)[] = this.columnConditions(own);
    // A group holds when any of its alternatives does; an alternative without conditions holds for every row.
    for (const group of anyOf ?? []) {
      const alternatives = group.map((alternative) => and(...this.columnConditions(alternative)));
      if (alternatives.length > 0 && alternatives.every((sql) => sql !== undefined))
        conditions.push(or(...alternatives));
    }
    if (excludeIds?.length) conditions.push(noneOf(this.columns.id, excludeIds));
    if (search) conditions.push(this.likeCondition(search));
    return and(...conditions);
  }

  /**
   * Builds the conditions on columns that must all hold: equality, ranges, allowed value sets, and not empty.
   * @param conditions - `filter`, `ranges`, `oneOf`, and `notNull`.
   * @returns array of conditions; empty when nothing constrains.
   */
  private columnConditions<T>({ filter, ranges, oneOf, notNull }: ColumnConditions<T>): SQL[] {
    const conditions: SQL[] = [];
    if (filter) conditions.push(...this.equalityConditions(filter));
    if (ranges) conditions.push(...this.rangeConditions(ranges));
    if (oneOf) conditions.push(...oneOf.map((o) => oneOfValues(this.columns[o.column as string], o.values)));
    if (notNull) conditions.push(...notNull.map((column) => isNotNull(this.columns[column as string])));
    return conditions;
  }

  /**
   * Builds one `column = value` SQL condition per defined field in the filter; `null` becomes `column IS NULL`.
   * @param filter - partial row; undefined fields are skipped.
   * @returns array of equality conditions.
   */
  equalityConditions<T>(filter: Partial<T>): SQL[] {
    return Object.entries(filter as Record<string, unknown>)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => (value === null ? isNull(this.columns[key]) : eq(this.columns[key], value)));
  }

  /**
   * Maps sort specs to Drizzle ORDER BY clauses in the given order.
   * When `nulls` is set, emits a raw `<col> <dir> NULLS FIRST|LAST` fragment;
   * otherwise delegates to Drizzle's `asc()` / `desc()` helpers. An `alphanumeric` spec sorts by `sort_key(<col>)`.
   * A `rank` spec sorts by the position of the value in the list; with `nulls`, an empty value has no position and
   * goes where `nulls` says.
   * @param sort - list of column + direction (+ optional nulls and alphanumeric) tuples.
   * @returns array of SQL ORDER BY clauses.
   */
  orderByClauses<T>(sort: SortSpec<T>[]): SQL[] {
    return sort.map((s) => {
      const source = this.columns[s.column as string];
      const column = s.rank?.length
        ? rankOf(source, s.rank, s.nulls !== undefined)
        : s.alphanumeric
          ? sql`sort_key(${source})`
          : source;
      if (s.nulls) {
        const direction = s.order === 'desc' ? sql`desc` : sql`asc`;
        const nullsClause = s.nulls === 'first' ? sql`nulls first` : sql`nulls last`;
        return sql`${column} ${direction} ${nullsClause}`;
      }
      return s.order === 'desc' ? desc(column) : asc(column);
    });
  }

  /**
   * Builds `column >= gte`, `column <= lte`, and `column < lt` conditions; undefined bounds are skipped.
   * @param ranges - columns with optional lower and upper bounds.
   * @returns array of bound conditions.
   */
  private rangeConditions<T>(ranges: RangeSpec<T>[]): SQL[] {
    const conditions: SQL[] = [];
    for (const r of ranges) {
      const column = this.columns[r.column as string];
      if (r.gte !== undefined) conditions.push(gte(column, r.gte));
      if (r.lte !== undefined) conditions.push(lte(column, r.lte));
      if (r.lt !== undefined) conditions.push(lt(column, r.lt));
    }
    return conditions;
  }

  /**
   * Builds a case-insensitive, Unicode-aware LIKE condition with literal `%`/`_`/`\` escaping.
   * Values are compared as text, so number columns match as SQLite stores them (`1234.5`, `100.0`).
   * Multiple columns are OR-joined so the term can match in any of them.
   * The allowed value sets of `orOneOf` are OR-joined to them.
   * @param search - columns to match and term to search for.
   * @returns the LIKE condition, or undefined if the trimmed term is empty or no columns are given.
   */
  private likeCondition<T>(search: SearchSpec<T>): SQL | undefined {
    const term = search.term.trim();
    if (!term || search.columns.length === 0) return undefined;
    const pattern = `%${escapeLike(term.normalize('NFC').toLowerCase())}%`;
    const clauses = search.columns.map((c) =>
      like(sql`lower(cast(${this.columns[c as string]} as text))`, sql`${pattern} ESCAPE '\\'`),
    );
    const others = (search.orOneOf ?? []).map((o) => oneOfValues(this.columns[o.column as string], o.values));
    return or(...clauses, ...others);
  }
}

/**
 * Above this many values a list goes to SQLite as one JSON value, as SQLite takes at most 32,766 values in one query.
 */
const VALUES_PER_LIST = 500;

/**
 * `column IN (...)`; a list longer than `VALUES_PER_LIST` is read from one JSON value.
 * @param column - the column.
 * @param values - the allowed values.
 * @returns the SQL condition.
 */
function oneOfValues(column: AnyColumn, values: readonly unknown[]): SQL {
  return values.length > VALUES_PER_LIST
    ? sql`${column} in (select value from json_each(${JSON.stringify(values)}))`
    : inArray(column, [...values]);
}

/**
 * `column NOT IN (...)`; a list longer than `VALUES_PER_LIST` is read from one JSON value.
 * @param column - the column.
 * @param values - the values left out.
 * @returns the SQL condition.
 */
function noneOf(column: AnyColumn, values: readonly unknown[]): SQL {
  return values.length > VALUES_PER_LIST
    ? sql`${column} not in (select value from json_each(${JSON.stringify(values)}))`
    : notInArray(column, [...values]);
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
 * The position of a column's value in a list, as a SQL expression; a value outside the list comes after all of them.
 * @param column - the column.
 * @param values - the values in their order; not empty.
 * @param emptyApart - whether an empty value has no position, so the sort places it by its `nulls`.
 * @returns a `CASE` expression.
 */
function rankOf(column: AnyColumn, values: readonly unknown[], emptyApart = false): SQL {
  const cases = values.map((value, index) => sql`when ${value} then ${index}`);
  const rank = sql`case ${column} ${sql.join(cases, sql` `)} else ${values.length} end`;
  return emptyApart ? sql`case when ${column} is null then null else ${rank} end` : rank;
}
