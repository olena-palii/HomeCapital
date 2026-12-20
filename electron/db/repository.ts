/**
 * Sort by one column.
 * `order` is `asc` (ascending, smallest first) or `desc` (descending, largest first).
 * `nulls` puts empty values `first` or `last`; when omitted,
 * SQLite's default applies (nulls first for `asc`, last for `desc`).
 * `alphanumeric` sorts text in alphanumeric order ignoring case, Cyrillic included, numbers by value; otherwise values sort as stored.
 * `rank` sorts by the position of the column's value in this list, values outside it last, such as the ids of
 * another table's rows in the order of their names.
 * @example { column: 'name', order: 'asc', nulls: 'last', alphanumeric: true }
 * @example { column: 'institution_id', order: 'asc', rank: [3, 0, 1] }
 */
export type SortSpec<T> = {
  column: keyof T;
  order: 'asc' | 'desc';
  nulls?: 'first' | 'last';
  alphanumeric?: boolean;
  rank?: readonly unknown[];
};

/**
 * Text search across several columns.
 * A row matches when any of the `columns` contains `term`: partial and case-insensitive.
 * An empty or whitespace-only `term` matches every row.
 * `orOneOf`: a row also matches when one of these columns has one of its allowed values, such as the ids of the
 * rows of another table that contain the term.
 * @example { columns: ['name', 'code'], term: 'eur' } // matches 'EUR', 'Euro'
 * @example { columns: ['description'], term: 'mono', orOneOf: [{ column: 'institution_id', values: [3] }] }
 */
export type SearchSpec<T> = { columns: readonly (keyof T)[]; term: string; orOneOf?: OneOfSpec<T>[] };

/**
 * Range on one column.
 * `gte` means "greater than or equal" (`>=`): the lower bound.
 * `lte` means "less than or equal" (`<=`): the upper bound.
 * `lt` means "less than" (`<`): an upper bound that leaves the value itself out.
 * Any bound may be omitted to leave that side open.
 * @example { column: 'date', gte: '2024-01-01', lte: '2024-12-31' } // whole year 2024
 * @example { column: 'original_amount', lt: 0 } // below zero
 */
export type RangeSpec<T> = { column: keyof T; gte?: unknown; lte?: unknown; lt?: unknown };

/**
 * Set of allowed values for one column: the column must equal any of `values`.
 * @example { column: 'type', values: ['expenses', 'taxes'] }
 */
export type OneOfSpec<T> = { column: keyof T; values: readonly unknown[] };

/**
 * Conditions on the columns of a row that must all hold (AND); omitted ones don't constrain.
 * `filter`: columns equal to the given values; `null` matches empty values.
 * `ranges`: column values inside each inclusive range; an empty value is in no range.
 * `oneOf`: column values among each set of allowed values.
 * `notNull`: columns that have a value.
 * @example { filter: { currency: 'EUR' }, ranges: [{ column: 'date', gte: '2024-01-01' }], notNull: ['amount'] }
 */
export type ColumnConditions<T> = {
  filter?: Partial<T>;
  ranges?: RangeSpec<T>[];
  oneOf?: OneOfSpec<T>[];
  notNull?: readonly (keyof T)[];
};

/**
 * Which rows to match. All given conditions must hold (AND); omitted ones don't constrain.
 * `filter`, `ranges`, `oneOf`, `notNull`: conditions on columns, as `ColumnConditions`.
 * `anyOf`: groups of alternatives. A row matches a group when any of its alternatives holds (OR), an alternative
 * being conditions that all hold; every group must match. A group without alternatives matches every row.
 * `excludeIds`: rows whose id is not in the list.
 * `search`: text search across columns.
 * @example { filter: { regular: true }, excludeIds: [3], search: { columns: ['name'], term: 'food' } }
 * @example { anyOf: [[{ ranges: [{ column: 'sent_date', gte: '2024-01-01' }] }, { ranges: [{ column: 'received_date', gte: '2024-01-01' }] }]] }
 */
export type FilterOptions<T> = ColumnConditions<T> & {
  anyOf?: ColumnConditions<T>[][];
  excludeIds?: number[];
  search?: SearchSpec<T>;
};

/**
 * Rows a batch operation acts on: either an explicit list of ids, or every row matching a filter.
 * An empty id list selects nothing; an empty filter selects every row.
 * @example [1, 2, 5]
 * @example { filter: { regular: true }, excludeIds: [3] }
 */
export type Selection<T> = number[] | FilterOptions<T>;

/**
 * One page of filtered rows.
 * `sort` is applied in order: later specs break ties of earlier ones.
 * `page` is 1-based; `size` is the number of rows per page.
 * @example { search: { columns: ['name'], term: 'food' }, sort: [{ column: 'name', order: 'asc' }], page: 1, size: 20 }
 */
export type ListOptions<T> = FilterOptions<T> & {
  sort: SortSpec<T>[];
  page: number;
  size: number;
};

/**
 * Rows to export, without pagination.
 * `selection` picks the rows; `sort` orders them, later specs breaking ties of earlier ones.
 * @example { selection: [1, 2, 5], sort: [{ column: 'name', order: 'asc' }] }
 */
export type ExportOptions<T> = {
  selection: Selection<T>;
  sort: SortSpec<T>[];
};

/**
 * One page of rows.
 * `items` are the rows on this page; `total` counts all matching rows across pages.
 * `totalPages` is `total / size` rounded up (0 when nothing matches).
 * `page` and `size` echo the request.
 * @example { items: [...], total: 45, totalPages: 3, page: 1, size: 20 }
 */
export type ListResult<T> = {
  items: T[];
  total: number;
  totalPages: number;
  page: number;
  size: number;
};

/**
 * Sums of one column per group of rows.
 * Rows matching the filter are grouped by the `groupBy` columns, and by the year/month of `yearOf`/`monthOf`
 * `YYYY-MM-DD` columns when given; each group's `sum` is `null` when every value is empty.
 * @example { filter: { currency: 'UAH' }, column: 'amount', groupBy: ['category_id'], yearOf: 'date' }
 */
export type SumOptions<T, K extends keyof T> = FilterOptions<T> & {
  column: keyof T;
  groupBy: readonly K[];
  yearOf?: keyof T;
  /** Group by 1-based calendar month (1..12) of a `YYYY-MM-DD` column. */
  monthOf?: keyof T;
};

/** One group of a sum: its `groupBy` values, optional `year`/`month`, the sum, and row counts. */
export type SumRow<T, K extends keyof T> = Pick<T, K> & {
  year?: number;
  month?: number;
  sum: number | null;
  /** All matching rows in the group (including null `column`). */
  count: number;
  /** Matching rows in the group whose `column` is not null. */
  filled: number;
};

/**
 * Total of one column over all matching rows.
 * `count` is the number of matching rows; `filled` the number of them whose value is not empty.
 * @example { sum: 1250.5, count: 40, filled: 38 }
 */
export type Totals = { sum: number; count: number; filled: number };

export type InsertResult<TRow, TInsert> = { inserted: TRow[]; duplicates: TInsert[] };
export type UpdateResult<TRow> = { updated: TRow[]; duplicated: boolean };
export type UpsertResult<TRow, TInsert> = { inserted: TRow[]; updated: TRow[]; duplicates: TInsert[] };
export type DeleteResult<TRow> = { deleted: TRow[]; blocked: { row: TRow; referencedBy: string }[] };
/**
 * Rows of another table that point at one row: how many, and their original currencies A→Z (none for a table
 * without a currency).
 * @example { table: 'balances', count: 13, currencies: ['UAH', 'USD'] }
 */
export type Relation = { table: string; count: number; currencies: string[] };

/** Reads of a table or a view. */
export interface ReadRepository<TRow, TColumn extends keyof TRow = keyof TRow> {
  /** Table or view name. */
  readonly name: string;
  readonly columns: readonly TColumn[];

  find(filter: Partial<TRow>): TRow[];
  /** One page of rows; a `total` already known for the same filter skips counting the rows again. */
  list(options: ListOptions<TRow>, total?: number): ListResult<TRow>;
  export(options: ExportOptions<TRow>): TRow[];
  sum<K extends keyof TRow>(options: SumOptions<TRow, K>): SumRow<TRow, K>[];
  /** Sum of one column over all matching rows, with the row counts. */
  totals(options: FilterOptions<TRow> & { column: keyof TRow }): Totals;
  /** The columns with a value in at least one matching row, in column order. */
  filled(options: FilterOptions<TRow>): TColumn[];
  /** Smallest value of a column; `null` when there are no rows. */
  min<K extends keyof TRow>(column: K): TRow[K] | null;
  /** Largest value of a column; `null` when there are no rows. */
  max<K extends keyof TRow>(column: K): TRow[K] | null;
  /** Distinct years of a `YYYY-MM-DD` text column, ascending. */
  years(column: keyof TRow): number[];
  /** Distinct combinations of the given columns' values, unordered. */
  distinct<K extends keyof TRow>(columns: readonly K[], options?: FilterOptions<TRow>): Pick<TRow, K>[];
}

/** Reads and writes of a table. */
export interface Repository<TRow, TInsert, TColumn extends keyof TRow = keyof TRow> extends ReadRepository<
  TRow,
  TColumn
> {
  insert(rows: TInsert[]): InsertResult<TRow, TInsert>;
  /** Inserts the rows whose unique keys are free and skips the rest without reading them; returns the inserted rows. */
  insertNew(rows: TInsert[]): TRow[];
  upsert(rows: TInsert[]): UpsertResult<TRow, TInsert>;
  replace(rows: TInsert[]): void;
  update(selection: Selection<TRow>, patch: Partial<TInsert>): UpdateResult<TRow>;
  delete(selection: Selection<TRow>): DeleteResult<TRow>;
  /** The rows that keep the row of an id from being deleted, per table that has any, A→Z by table. */
  relations(id: number): Relation[];
}
