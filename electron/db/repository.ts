type ValuesInRankOrderOthersLast = readonly unknown[];

export type SortSpec<T> = {
  column: keyof T;
  order: 'asc' | 'desc';
  nulls?: 'first' | 'last';
  alphanumeric?: boolean;
  rank?: ValuesInRankOrderOthersLast;
};

export type SearchSpec<T> = { columns: readonly (keyof T)[]; term: string; orOneOf?: OneOfSpec<T>[] };

export type RangeSpec<T> = { column: keyof T; gte?: unknown; lte?: unknown; lt?: unknown };

export type OneOfSpec<T> = { column: keyof T; values: readonly unknown[] };

export type ColumnConditions<T> = {
  filter?: Partial<T>;
  ranges?: RangeSpec<T>[];
  oneOf?: OneOfSpec<T>[];
  notNull?: readonly (keyof T)[];
};

export type FilterOptions<T> = ColumnConditions<T> & {
  anyOf?: ColumnConditions<T>[][];
  excludeIds?: number[];
  search?: SearchSpec<T>;
};

export type Selection<T> = number[] | FilterOptions<T>;

type OneBasedPage = number;

type RowsPerPage = number;

export type ListOptions<T> = FilterOptions<T> & {
  sort: SortSpec<T>[];
  page: OneBasedPage;
  size: RowsPerPage;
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

export type SumOptions<T, K extends keyof T> = FilterOptions<T> & {
  column: keyof T;
  groupBy: readonly K[];
  yearOf?: keyof T;
  monthOf?: keyof T;
};

export type SumRow<T, K extends keyof T> = Pick<T, K> & {
  year?: number;
  month?: number;
  sum: number | null;
  count: number;
  filled: number;
};

export type Totals = { sum: number; count: number; filled: number };

export type InsertResult<TRow, TInsert> = { inserted: TRow[]; duplicates: TInsert[] };
export type UpdateResult<TRow> = { updated: TRow[]; duplicated: boolean };
export type UpsertResult<TRow, TInsert> = { inserted: TRow[]; updated: TRow[]; duplicates: TInsert[] };
export type DeleteResult<TRow> = { deleted: TRow[]; blocked: { row: TRow; referencedBy: string }[] };

export type Relation = { table: string; count: number; currencies: string[] };

export interface ReadRepository<TRow, TColumn extends keyof TRow = keyof TRow> {
  readonly name: string;
  readonly columns: readonly TColumn[];

  find(filter: Partial<TRow>): TRow[];
  list(options: ListOptions<TRow>, knownTotalOfSameFilter?: number): ListResult<TRow>;
  export(options: ExportOptions<TRow>): TRow[];
  sum<K extends keyof TRow>(options: SumOptions<TRow, K>): SumRow<TRow, K>[];
  totals(options: FilterOptions<TRow> & { column: keyof TRow }): Totals;
  filled(options: FilterOptions<TRow>): TColumn[];
  min<K extends keyof TRow>(column: K): TRow[K] | null;
  max<K extends keyof TRow>(column: K): TRow[K] | null;
  years(column: keyof TRow): number[];
  distinct<K extends keyof TRow>(columns: readonly K[], options?: FilterOptions<TRow>): Pick<TRow, K>[];
}

export interface Repository<TRow, TInsert, TColumn extends keyof TRow = keyof TRow> extends ReadRepository<
  TRow,
  TColumn
> {
  insert(rows: TInsert[]): InsertResult<TRow, TInsert>;
  insertNew(rows: TInsert[]): TRow[];
  upsert(rows: TInsert[]): UpsertResult<TRow, TInsert>;
  replace(rows: TInsert[]): void;
  update(selection: Selection<TRow>, patch: Partial<TInsert>): UpdateResult<TRow>;
  delete(selection: Selection<TRow>): DeleteResult<TRow>;
  relations(id: number): Relation[];
}
