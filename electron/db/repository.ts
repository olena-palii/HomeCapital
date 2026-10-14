/**
 * Sort by one column.
 * `order` is `asc` (ascending, smallest first) or `desc` (descending, largest first).
 * `nulls` puts empty values `first` or `last`; when omitted,
 * SQLite's default applies (nulls first for `asc`, last for `desc`).
 * @example { column: 'name', order: 'asc', nulls: 'last' }
 */
export type SortSpec<T> = { column: keyof T; order: 'asc' | 'desc'; nulls?: 'first' | 'last' };

/**
 * Text search across several columns.
 * A row matches when any of the `columns` contains `term`: partial and case-insensitive.
 * An empty or whitespace-only `term` matches every row.
 * @example { columns: ['name', 'code'], term: 'eur' } // matches 'EUR', 'Euro'
 */
export type SearchSpec<T> = { columns: readonly (keyof T)[]; term: string };

/**
 * Inclusive range on one column.
 * `gte` means "greater than or equal" (`>=`): the lower bound.
 * `lte` means "less than or equal" (`<=`): the upper bound.
 * Either bound may be omitted to leave that side open.
 * @example { column: 'date', gte: '2024-01-01', lte: '2024-12-31' } // whole year 2024
 */
export type RangeSpec<T> = { column: keyof T; gte?: unknown; lte?: unknown };

/**
 * Set of allowed values for one column: the column must equal any of `values`.
 * @example { column: 'type', values: ['expenses', 'taxes'] }
 */
export type OneOfSpec<T> = { column: keyof T; values: readonly unknown[] };

/**
 * Which rows to match. All given conditions must hold (AND); omitted ones don't constrain.
 * `filter`: columns equal to the given values; `null` matches empty values.
 * `ranges`: column values inside each inclusive range.
 * `oneOf`: column values among each set of allowed values.
 * `excludeIds`: rows whose id is not in the list.
 * `search`: text search across columns.
 * @example { filter: { regular: true }, excludeIds: [3], search: { columns: ['name'], term: 'food' } }
 */
export type FilterOptions<T> = {
  filter?: Partial<T>;
  ranges?: RangeSpec<T>[];
  oneOf?: OneOfSpec<T>[];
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

export type InsertResult<TRow, TInsert> = { inserted: TRow[]; duplicates: TInsert[] };
export type UpdateResult<TRow> = { updated: TRow[]; duplicated: boolean };
export type UpsertResult<TRow, TInsert> = { inserted: TRow[]; updated: TRow[]; duplicates: TInsert[] };
export type DeleteResult<TRow> = { deleted: TRow[]; blocked: { row: TRow; referencedBy: string }[] };

/** Reads of a table or a view. */
export interface ReadRepository<TRow, TColumn extends keyof TRow = keyof TRow> {
  /** Table or view name. */
  readonly name: string;
  readonly columns: readonly TColumn[];

  find(filter: Partial<TRow>): TRow[];
  list(options: ListOptions<TRow>): ListResult<TRow>;
  export(options: ExportOptions<TRow>): TRow[];
}

/** Reads and writes of a table. */
export interface Repository<TRow, TInsert, TColumn extends keyof TRow = keyof TRow> extends ReadRepository<
  TRow,
  TColumn
> {
  insert(rows: TInsert[]): InsertResult<TRow, TInsert>;
  upsert(rows: TInsert[]): UpsertResult<TRow, TInsert>;
  replace(rows: TInsert[]): TRow[];
  update(selection: Selection<TRow>, patch: Partial<TInsert>): UpdateResult<TRow>;
  delete(selection: Selection<TRow>): DeleteResult<TRow>;
}
