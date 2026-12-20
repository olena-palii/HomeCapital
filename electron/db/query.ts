import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, like, lt, lte, notInArray, or, sql } from 'drizzle-orm';
import type { AnyColumn, SQL } from 'drizzle-orm';
import type { ColumnConditions, FilterOptions, RangeSpec, SearchSpec, Selection, SortSpec } from './repository';

export type Columns = Record<string, AnyColumn>;

export class Query {
  constructor(private readonly columns: Columns) {}

  whereFromSelection<T>(selection: Selection<T>): SQL | undefined {
    return Array.isArray(selection) ? this.whereFromIds(selection) : this.whereFromFilter(selection);
  }

  whereFromIds(ids: number[]): SQL {
    return oneOfValues(this.columns.id, ids);
  }

  whereFromFilter<T>({ anyOf, excludeIds, search, ...own }: FilterOptions<T>): SQL | undefined {
    const conditions: (SQL | undefined)[] = this.columnConditions(own);
    for (const group of anyOf ?? []) {
      const alternatives = group.map((alternative) => and(...this.columnConditions(alternative)));
      const someAlternativeHoldsForEveryRow = alternatives.some((sql) => sql === undefined);
      if (alternatives.length > 0 && !someAlternativeHoldsForEveryRow) conditions.push(or(...alternatives));
    }
    if (excludeIds?.length) conditions.push(noneOf(this.columns.id, excludeIds));
    if (search) conditions.push(this.likeCondition(search));
    return and(...conditions);
  }

  private columnConditions<T>({ filter, ranges, oneOf, notNull }: ColumnConditions<T>): SQL[] {
    const conditions: SQL[] = [];
    if (filter) conditions.push(...this.equalityConditions(filter));
    if (ranges) conditions.push(...this.rangeConditions(ranges));
    if (oneOf) conditions.push(...oneOf.map((o) => oneOfValues(this.columns[o.column as string], o.values)));
    if (notNull) conditions.push(...notNull.map((column) => isNotNull(this.columns[column as string])));
    return conditions;
  }

  equalityConditions<T>(filter: Partial<T>): SQL[] {
    return Object.entries(filter as Record<string, unknown>)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => (value === null ? isNull(this.columns[key]) : eq(this.columns[key], value)));
  }

  orderByClauses<T>(sort: SortSpec<T>[]): SQL[] {
    return sort.map((s) => {
      const source = this.columns[s.column as string];
      const column = s.rank?.length
        ? rankInListOutsideLast(source, s.rank, s.nulls !== undefined)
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

  private likeCondition<T>(search: SearchSpec<T>): SQL | undefined {
    const term = search.term.trim();
    if (!term || search.columns.length === 0) return undefined;
    const pattern = `%${escapeLikeWildcards(term.normalize('NFC').toLowerCase())}%`;
    const clauses = search.columns.map((c) => {
      const asSqliteStoresItAsText = sql`cast(${this.columns[c as string]} as text)`;
      return like(sql`lower(${asSqliteStoresItAsText})`, sql`${pattern} ESCAPE '\\'`);
    });
    const others = (search.orOneOf ?? []).map((o) => oneOfValues(this.columns[o.column as string], o.values));
    return or(...clauses, ...others);
  }
}

const VALUES_PER_LIST_UNDER_SQLITE_LIMIT = 500;

function oneOfValues(column: AnyColumn, values: readonly unknown[]): SQL {
  return values.length > VALUES_PER_LIST_UNDER_SQLITE_LIMIT
    ? sql`${column} in (select value from json_each(${JSON.stringify(values)}))`
    : inArray(column, [...values]);
}

function noneOf(column: AnyColumn, values: readonly unknown[]): SQL {
  return values.length > VALUES_PER_LIST_UNDER_SQLITE_LIMIT
    ? sql`${column} not in (select value from json_each(${JSON.stringify(values)}))`
    : notInArray(column, [...values]);
}

function escapeLikeWildcards(s: string): string {
  return s.replace(/[\\%_]/g, '\\$&');
}

function rankInListOutsideLast(column: AnyColumn, values: readonly unknown[], emptyApartForItsNulls = false): SQL {
  const cases = values.map((value, index) => sql`when ${value} then ${index}`);
  const rank = sql`case ${column} ${sql.join(cases, sql` `)} else ${values.length} end`;
  return emptyApartForItsNulls ? sql`case when ${column} is null then null else ${rank} end` : rank;
}
