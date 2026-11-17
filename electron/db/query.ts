import { and, asc, desc, eq, gte, inArray, isNull, like, lte, notInArray, or, sql } from 'drizzle-orm';
import type { AnyColumn, SQL } from 'drizzle-orm';
import type { FilterOptions, RangeSpec, SearchSpec, Selection, SortSpec } from './repository';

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
    return inArray(this.columns.id, ids);
  }

  /**
   * Combines equality filters, ranges, allowed value sets, excluded ids, and search into a single AND-joined WHERE clause.
   * @param options - filter (equality), ranges (inclusive bounds), oneOf (allowed values), excludeIds, and search.
   * @returns the combined SQL condition, or undefined if nothing constrains.
   */
  whereFromFilter<T>({ filter, ranges, oneOf, excludeIds, search }: FilterOptions<T>): SQL | undefined {
    const conditions: (SQL | undefined)[] = [];
    if (filter) conditions.push(...this.equalityConditions(filter));
    if (ranges) conditions.push(...this.rangeConditions(ranges));
    if (oneOf) conditions.push(...oneOf.map((o) => inArray(this.columns[o.column as string], [...o.values])));
    if (excludeIds?.length) conditions.push(notInArray(this.columns.id, excludeIds));
    if (search) conditions.push(this.likeCondition(search));
    return and(...conditions);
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
   * @param sort - list of column + direction (+ optional nulls and alphanumeric) tuples.
   * @returns array of SQL ORDER BY clauses.
   */
  orderByClauses<T>(sort: SortSpec<T>[]): SQL[] {
    return sort.map((s) => {
      const source = this.columns[s.column as string];
      const column = s.alphanumeric ? sql`sort_key(${source})` : source;
      if (s.nulls) {
        const direction = s.order === 'desc' ? sql`desc` : sql`asc`;
        const nullsClause = s.nulls === 'first' ? sql`nulls first` : sql`nulls last`;
        return sql`${column} ${direction} ${nullsClause}`;
      }
      return s.order === 'desc' ? desc(column) : asc(column);
    });
  }

  /**
   * Builds inclusive `column >= gte` / `column <= lte` conditions; undefined bounds are skipped.
   * @param ranges - columns with optional lower and upper bounds.
   * @returns array of bound conditions.
   */
  private rangeConditions<T>(ranges: RangeSpec<T>[]): SQL[] {
    const conditions: SQL[] = [];
    for (const r of ranges) {
      const column = this.columns[r.column as string];
      if (r.gte !== undefined) conditions.push(gte(column, r.gte));
      if (r.lte !== undefined) conditions.push(lte(column, r.lte));
    }
    return conditions;
  }

  /**
   * Builds a case-insensitive, Unicode-aware LIKE condition with literal `%`/`_`/`\` escaping.
   * Values are compared as text, so number columns match as SQLite stores them (`1234.5`, `100.0`).
   * Multiple columns are OR-joined so the term can match in any of them.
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
    return or(...clauses);
  }
}

/**
 * Escapes `\`, `%`, and `_` so they match literally inside a SQL LIKE pattern instead of acting as wildcards.
 * @param s - raw search term.
 * @returns the escaped term, ready to embed inside `%...%` with `ESCAPE '\\'`.
 */
function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, '\\$&');
}
