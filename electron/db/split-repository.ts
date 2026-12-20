import type { ExportOptions, ListOptions, ListResult, ReadRepository, Repository, SortSpec } from './repository';

export class ListingRepository<TRow, TInsert> implements Repository<TRow, TInsert> {
  readonly name: string;
  readonly columns: readonly (keyof TRow)[];
  readonly find: Repository<TRow, TInsert>['find'];
  readonly sum: Repository<TRow, TInsert>['sum'];
  readonly totals: Repository<TRow, TInsert>['totals'];
  readonly filled: Repository<TRow, TInsert>['filled'];
  readonly min: Repository<TRow, TInsert>['min'];
  readonly max: Repository<TRow, TInsert>['max'];
  readonly years: Repository<TRow, TInsert>['years'];
  readonly distinct: Repository<TRow, TInsert>['distinct'];
  readonly insert: Repository<TRow, TInsert>['insert'];
  readonly insertNew: Repository<TRow, TInsert>['insertNew'];
  readonly upsert: Repository<TRow, TInsert>['upsert'];
  readonly replace: Repository<TRow, TInsert>['replace'];
  readonly update: Repository<TRow, TInsert>['update'];
  readonly delete: Repository<TRow, TInsert>['delete'];
  readonly relations: Repository<TRow, TInsert>['relations'];

  constructor(
    private readonly table: Repository<TRow, TInsert>,
    private readonly listing: ReadRepository<TRow>,
  ) {
    this.name = table.name;
    this.columns = listing.columns;
    this.find = table.find.bind(table);
    this.sum = table.sum.bind(table);
    this.totals = table.totals.bind(table);
    this.filled = table.filled.bind(table);
    this.min = table.min.bind(table);
    this.max = table.max.bind(table);
    this.years = table.years.bind(table);
    this.distinct = table.distinct.bind(table);
    this.insert = table.insert.bind(table);
    this.insertNew = table.insertNew.bind(table);
    this.upsert = table.upsert.bind(table);
    this.replace = table.replace.bind(table);
    this.update = table.update.bind(table);
    this.delete = table.delete.bind(table);
    this.relations = table.relations.bind(table);
  }

  list(options: ListOptions<TRow>, total?: number): ListResult<TRow> {
    return (this.sortsOnlyByTableColumns(options.sort) ? this.table : this.listing).list(options, total);
  }

  export(options: ExportOptions<TRow>): TRow[] {
    return (this.sortsOnlyByTableColumns(options.sort) ? this.table : this.listing).export(options);
  }

  private sortsOnlyByTableColumns(sort: SortSpec<TRow>[]): boolean {
    const tableColumns = this.table.columns;
    return sort.every((spec) => tableColumns.includes(spec.column));
  }
}
