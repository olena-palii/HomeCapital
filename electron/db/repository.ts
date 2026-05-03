export type SortSpec<T> = { column: keyof T; order: 'asc' | 'desc'; nulls?: 'first' | 'last' };
export type SearchSpec<T> = { columns: readonly (keyof T)[]; term: string };

export type FilterOptions<T> = {
  filter?: Partial<T>;
  excludeIds?: number[];
  search?: SearchSpec<T>;
};

export type Selection<T> = number[] | FilterOptions<T>;

export type ListOptions<T> = FilterOptions<T> & {
  sort: SortSpec<T>[];
  page: number;
  size: number;
};

export type ExportOptions<T> = {
  selection: Selection<T>;
  sort: SortSpec<T>[];
};

export type ListResult<T> = {
  items: T[];
  total: number;
  totalPages: number;
  page: number;
  size: number;
};

export type InsertResult<TRow, TInsert> = { inserted: TRow[]; duplicates: TInsert[] };
export type UpdateResult<TRow> = { updated: TRow[]; duplicated: boolean };
export type DeduplicateResult<R> = { fresh: R[]; duplicates: R[] };

export interface Repository<TRow, TInsert, TColumn extends keyof TRow = keyof TRow> {
  readonly columns: readonly TColumn[];

  insert(rows: TInsert[]): InsertResult<TRow, TInsert>;
  find(filter: Partial<TRow>): TRow[];
  list(options: ListOptions<TRow>): ListResult<TRow>;
  update(selection: Selection<TRow>, patch: Partial<TInsert>): UpdateResult<TRow>;
  delete(selection: Selection<TRow>): number;
  export(options: ExportOptions<TRow>): TRow[];
  deduplicate<R extends Record<string, unknown>>(rows: R[]): DeduplicateResult<R>;
  resolveDefaults(row: Record<string, unknown>): Record<string, unknown>;
}
