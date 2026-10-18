import type { FilterOptions, ListResult, RateMatch, ReadRepository, Repository, SortSpec } from '@db';
import { ImportService } from './service';
import type { ListOptions, TableSelection } from './service';
import type { Result } from './errors';
import { Converter } from './converter';
import type { ConvertedInsert, ConvertedRow, ConvertibleRow, RateChange, StoredRates } from './converter';
import type { Field, FilterDtoOf, LabelsOf } from './fields';

/** Sort chosen by the caller. */
type SortOptions<T> = { sortBy?: keyof T; sortOrder?: 'asc' | 'desc' };

/** Converted columns a list row gains when a currency is chosen. */
export type ConvertedColumns = { currency: string; amount: number | null; rate_match: RateMatch };

/** Stored rates, plus a way to hear about every change to them. */
export interface RatesSource extends StoredRates {
  onRatesChanged(listener: (changes: RateChange[]) => void): void;
  /** Fetches the given rates online when they are missing; resolves when done, never rejects. */
  ensure(needs: RateChange[]): Promise<void>;
}

/** Default currencies, in priority order. */
export interface DefaultCurrencies {
  defaultCodes(): string[];
  onDefaultAdded(listener: (code: string) => void): void;
}

/**
 * Service of a table with `date`, `original_amount`, `original_currency`, whose amounts are kept converted into
 * every default currency. `list` with a default `currency` adds the converted columns.
 */
export abstract class ConvertedService<
  TRow extends ConvertibleRow,
  TInsert,
  TFields extends Record<string, Field>,
> extends ImportService<TRow, TInsert, TFields> {
  protected readonly converter: Converter;

  constructor(
    repository: Repository<TRow, TInsert>,
    protected readonly readRepository: ReadRepository<TRow & ConvertedColumns>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly rates: RatesSource,
    private readonly defaultCurrencies: DefaultCurrencies,
    now?: () => Date,
  ) {
    super(repository, now);
    this.converter = new Converter(convertedRepository, repository as Repository<ConvertibleRow, unknown>, rates, () =>
      defaultCurrencies.defaultCodes(),
    );
    rates.onRatesChanged((changes) => this.converter.onRatesChanged(changes));
    defaultCurrencies.onDefaultAdded((code) => this.converter.onDefaultAdded(code));
  }

  /**
   * Lists rows; with a default `currency`, every row also carries its amount converted into that currency.
   * Without one (or with a currency that is not default), rows have no converted columns.
   * @param options - filter DTO, sort, pagination, and the currency to convert into.
   * @returns paginated result with totals.
   */
  list(
    options: ListOptions<FilterDtoOf<TFields>, TRow & ConvertedColumns> & { currency?: string } = {},
  ): ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields>> {
    const { currency, ...rest } = options;
    if (!this.isDefault(currency)) {
      // The converted columns are not there; sorting by one of them falls back to the default sort.
      const sortBy =
        rest.sortBy && this.repository.columns.includes(rest.sortBy as keyof TRow) ? rest.sortBy : undefined;
      return super.list({ ...rest, sortBy } as unknown as ListOptions<FilterDtoOf<TFields>, TRow>);
    }
    const page = Math.max(1, rest.page ?? 1);
    const size = Math.max(1, rest.size ?? 20);
    const result = this.readRepository.list({
      ...this.convertedFilter(rest, currency),
      sort: this.convertedSort(rest as SortOptions<TRow>),
      page,
      size,
    });
    return { ...result, items: this.foreignFields.addLabels(result.items) };
  }

  /**
   * Exports the selected rows; with a default `currency` in the selection, the `amount` and `currency` columns
   * hold the converted values.
   * @param selection - explicit id list, or the list's filter DTO with sort, `excludeIds`, and `currency`.
   * @param columns - ordered column names.
   * @returns header row plus one row per selected entity, or issues when the columns are invalid.
   */
  export(
    selection: TableSelection<FilterDtoOf<TFields> & { currency?: string }, TRow & ConvertedColumns>,
    columns: (keyof TRow | 'amount' | 'currency')[],
  ): Result<string[][]> {
    return super.export(selection as TableSelection<FilterDtoOf<TFields>, TRow>, columns as (keyof TRow)[]);
  }

  protected exportColumns(): string[] {
    return [...super.exportColumns(), 'amount', 'currency'];
  }

  protected exportRows(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const currency = Array.isArray(selection) ? undefined : (selection as { currency?: string }).currency;
    if (Array.isArray(selection) || !this.isDefault(currency)) {
      return super.exportRows(selection);
    }
    const { excludeIds, ...rest } = selection as FilterDtoOf<TFields> & SortOptions<TRow> & { excludeIds?: number[] };
    return this.readRepository.export({
      selection: { ...this.convertedFilter(rest, currency), excludeIds },
      sort: this.convertedSort(rest),
    });
  }

  /**
   * Whether rows can be listed in this currency: it is one of the default currencies.
   * @param currency - currency code, or undefined when none was chosen.
   * @returns true for a default currency.
   */
  private isDefault(currency: string | undefined): currency is string {
    return currency !== undefined && this.defaultCurrencies.defaultCodes().includes(currency);
  }

  /**
   * Repository filter of the list view: the service filter plus the chosen currency.
   * @param filter - service filter DTO.
   * @param currency - default currency to convert into.
   * @returns the repository filter.
   */
  private convertedFilter(filter: object, currency: string) {
    const repo = this.toRepoFilter(filter);
    return { ...repo, filter: { ...repo.filter, currency } } as FilterOptions<TRow & ConvertedColumns>;
  }

  /**
   * Sort of the list view. A row without a rate has no amount; it goes last in either direction.
   * @param options - chosen sort column and order.
   * @returns the sort chain.
   */
  private convertedSort(options: SortOptions<TRow>): SortSpec<TRow & ConvertedColumns>[] {
    return this.toRepoSort(options.sortBy, options.sortOrder).map((spec) =>
      spec.column === 'amount' ? { ...spec, nulls: 'last' as const } : spec,
    );
  }

  /**
   * Converts the written rows from stored rates, then fetches the rates they lacked in the background; the rows are
   * updated again when those rates arrive.
   * @param rows - the written rows.
   */
  protected afterWrite(rows: TRow[]): void {
    const lacking = this.converter.refresh(rows);
    if (lacking.length > 0) void this.rates.ensure(lacking);
  }
}
