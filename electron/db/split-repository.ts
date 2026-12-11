import type { ExportOptions, ListOptions, ListResult, ReadRepository, Repository, SortSpec } from './repository';

/**
 * A repository that lists and exports from another source than the one it writes and answers every other read from:
 * a view with more columns than the table, such as the place of each row among all rows. The columns are those of
 * the listing, so a list sorts by any of them. A list or an export that sorts by the columns of the table only is
 * read from the table, so a read of a few rows does not pay for what the view works out over all of them.
 */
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

  /**
   * @param repository - the table: it writes and answers every read but a listing.
   * @param listing - the source that lists and exports.
   */
  constructor(
    private readonly repository: Repository<TRow, TInsert>,
    private readonly listing: ReadRepository<TRow>,
  ) {
    this.name = repository.name;
    this.columns = listing.columns;
    this.find = repository.find.bind(repository);
    this.sum = repository.sum.bind(repository);
    this.totals = repository.totals.bind(repository);
    this.filled = repository.filled.bind(repository);
    this.min = repository.min.bind(repository);
    this.max = repository.max.bind(repository);
    this.years = repository.years.bind(repository);
    this.distinct = repository.distinct.bind(repository);
    this.insert = repository.insert.bind(repository);
    this.insertNew = repository.insertNew.bind(repository);
    this.upsert = repository.upsert.bind(repository);
    this.replace = repository.replace.bind(repository);
    this.update = repository.update.bind(repository);
    this.delete = repository.delete.bind(repository);
    this.relations = repository.relations.bind(repository);
  }

  list(options: ListOptions<TRow>, total?: number): ListResult<TRow> {
    return (this.sortsByTable(options.sort) ? this.repository : this.listing).list(options, total);
  }

  export(options: ExportOptions<TRow>): TRow[] {
    return (this.sortsByTable(options.sort) ? this.repository : this.listing).export(options);
  }

  /** Whether a sort names only columns of the table. */
  private sortsByTable(sort: SortSpec<TRow>[]): boolean {
    const own = this.repository.columns;
    return sort.every((spec) => own.includes(spec.column));
  }
}
