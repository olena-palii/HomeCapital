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

/** Total of all matching rows in the chosen currency. */
/** The earliest date of a record with converted amounts: the first day of the exchange rate history. */
export const earliestRecordDate = '1999-01-01';

export type ListSummary = { totalAmount: number; currency: string; unconverted: number };

/** Stored rates, plus a way to hear about every change to them. */
export interface RatesSource extends StoredRates {
  onRatesChanged(listener: (changes: RateChange[]) => void): void;
  /** Fetches the given rates online when they are missing; resolves when done, never rejects. */
  ensure(needs: RateChange[]): Promise<void>;
}

/** A conversion without the rate of its date, and how its amount was found instead. */
export type LackingRate = RateChange & { match: Exclude<RateMatch, 'exact'> };

/** Records whose amounts are kept converted into the default currencies. */
export interface RecordsSource {
  /** Earliest record date; null when there are no records. */
  earliestDate(): string | null;
  /** How the amounts of each original currency into the current default currencies were found, each pair once. */
  rateMatches(): { currency: string; match: RateMatch }[];
  /** Conversions into the current default currencies without the rate of their date, with how they were found. */
  lackingRates(): LackingRate[];
}

/** Default currencies, in priority order. */
export interface DefaultCurrencies {
  defaultCodes(): string[];
  onDefaultAdded(listener: (code: string) => void): void;
  /** Called after a currency is added to the defaults, removed from them, or moved among them. */
  onDefaultsChanged(listener: () => void): void;
}

/**
 * Service of a table with `date`, `original_amount`, `original_currency`, whose amounts are kept converted into
 * every default currency. `list` with a default `currency` adds the converted columns.
 */
export abstract class ConvertedService<TRow extends ConvertibleRow, TInsert, TFields extends Record<string, Field>>
  extends ImportService<TRow, TInsert, TFields>
  implements RecordsSource
{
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
    defaultCurrencies.onDefaultsChanged(() => this.converter.onDefaultsChanged());
  }

  /**
   * Earliest record date.
   * @returns the date; null when there are no records.
   */
  earliestDate(): string | null {
    return this.repository.min('date');
  }

  /**
   * Conversions into the current default currencies without the rate of their date.
   * @returns the date, pair, and rate match of each such conversion.
   */
  lackingRates(): LackingRate[] {
    const defaults = new Set(this.defaultCurrencies.defaultCodes());
    return (['nearest', 'cross', 'missing'] as const).flatMap((match) =>
      this.readRepository
        .find({ rate_match: match } as Partial<TRow & ConvertedColumns>)
        .filter((row) => defaults.has(row.currency))
        .map((row) => ({ date: row.date, from: row.original_currency, to: row.currency, match })),
    );
  }

  /**
   * How the amounts of each original currency into the current default currencies were found.
   * @returns each original currency and rate match once.
   */
  rateMatches(): { currency: string; match: RateMatch }[] {
    const defaults = new Set(this.defaultCurrencies.defaultCodes());
    const seen = new Set<string>();
    const out: { currency: string; match: RateMatch }[] = [];
    for (const row of this.readRepository.distinct(['original_currency', 'currency', 'rate_match'] as (keyof (TRow &
      ConvertedColumns))[])) {
      const {
        original_currency: currency,
        currency: target,
        rate_match: match,
      } = row as unknown as {
        original_currency: string;
        currency: string;
        rate_match: RateMatch;
      };
      const key = `${currency}:${match}`;
      if (!defaults.has(target) || seen.has(key)) continue;
      seen.add(key);
      out.push({ currency, match });
    }
    return out;
  }

  /**
   * Lists rows; with a default `currency`, every row also carries its amount converted into that currency.
   * Without one (or with a currency that is not default), rows have no converted columns.
   * With any `currency`, the result has a `summary` of all matching rows; in a currency that is not default, every
   * matching row is unconverted.
   * @param options - filter DTO, sort, pagination, and the currency to convert into.
   * @returns paginated result with totals, and the summary when a currency was given.
   */
  list(
    options: ListOptions<FilterDtoOf<TFields>, TRow & ConvertedColumns> & { currency?: string } = {},
  ): ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields>> & { summary?: ListSummary } {
    const { currency, ...rest } = options;
    if (!this.isDefault(currency)) {
      // The converted columns are not there; sorting by one of them falls back to the default sort.
      const sortBy = this.isConvertedColumn(rest.sortBy) ? undefined : rest.sortBy;
      const result = super.list({ ...rest, sortBy } as unknown as ListOptions<FilterDtoOf<TFields>, TRow>);
      if (currency === undefined) return result;
      // Not converted into this currency: every matching row is unconverted.
      return { ...result, summary: { totalAmount: 0, currency, unconverted: result.total } };
    }
    const page = Math.max(1, rest.page ?? 1);
    const size = Math.max(1, rest.size ?? 20);
    const filter = this.convertedFilter(rest, currency);
    const totals = this.readRepository.totals({ ...filter, column: 'amount' });
    const result = this.readRepository.list(
      { ...filter, sort: this.convertedSort(rest as SortOptions<TRow>), page, size },
      totals.count,
    );
    const summary = { totalAmount: totals.sum, currency, unconverted: totals.count - totals.filled };
    return { ...result, items: this.foreignFields.addLabels(result.items), summary };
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
    if (Array.isArray(selection)) return super.exportRows(selection);
    if (!this.isDefault(currency)) {
      // The converted columns are not there; sorting by one of them falls back to the default sort.
      const { sortBy } = selection as SortOptions<TRow>;
      return super.exportRows({ ...selection, sortBy: this.isConvertedColumn(sortBy) ? undefined : sortBy });
    }
    const { excludeIds, ...rest } = selection as FilterDtoOf<TFields> & SortOptions<TRow> & { excludeIds?: number[] };
    return this.readRepository.export({
      selection: { ...this.convertedFilter(rest, currency), excludeIds },
      sort: this.convertedSort(rest),
    });
  }

  /**
   * Original currencies of every row of the table, whatever its year or the list's filters.
   * @returns the currency codes: default currencies in default order, then the others A→Z.
   */
  originalCurrencies(): string[] {
    const codes = this.repository.distinct(['original_currency']).map((r) => r.original_currency);
    const defaults = this.defaultCurrencies.defaultCodes();
    return [
      ...defaults.filter((code) => codes.includes(code)),
      ...codes.filter((code) => !defaults.includes(code)).sort(),
    ];
  }

  /**
   * Sort chain over every column of the list view: the table's columns plus the converted ones.
   * @param sortBy - primary sort column, or undefined for the default chain.
   * @param sortOrder - direction for the primary column.
   * @returns ordered sort spec list.
   * @throws Error when `sortBy` is not a column of the list view.
   */
  protected override toRepoSort(sortBy?: keyof TRow, sortOrder?: 'asc' | 'desc'): SortSpec<TRow>[] {
    return super.toRepoSort(sortBy, sortOrder, this.readRepository.columns);
  }

  /**
   * Whether a column is one of the converted columns, which the table does not have.
   * @param column - sort column, or undefined.
   * @returns true for `currency`, `amount`, and `rate_match`.
   */
  private isConvertedColumn(column: PropertyKey | undefined): boolean {
    return (
      column !== undefined &&
      !this.repository.columns.includes(column as keyof TRow) &&
      this.readRepository.columns.includes(column as keyof (TRow & ConvertedColumns))
    );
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
