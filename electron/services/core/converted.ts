import type { ColumnConditions, FilterOptions, ListResult, RateMatch, ReadRepository, Repository, SortSpec } from '@db';
import { log } from '@logger';
import { ImportService } from './service';
import type { DuplicatePolicy, ListOptions, TableSelection, UpdateResult, WriteCounts } from './service';
import { errorNotFound } from './errors';
import type { Issue, Result } from './errors';
import { Converter } from './converter';
import type { ConvertedInsert, ConvertedRow, ConvertibleRow, RateChange, StoredRates } from './converter';
import {
  CurrencyCodeField,
  DateField,
  Field,
  NonNegativeNumberField,
  RecordIdField,
  SignedNumberField,
  StringField,
  withoutFutureCheck,
} from './fields';
import type { CreateInputOf, FilterDtoOf, LabelsOf } from './fields';

/** Sort chosen by the caller. */
type SortOptions<T> = { sortBy?: keyof T; sortOrder?: 'asc' | 'desc' };

/**
 * What a listed record of a table with refunds says of the refunds linked to it: what they give back, as a positive
 * amount in the currency of the record, or `null` when one of them is in another currency. A record without refunds
 * does not have it.
 */
export type RefundedColumn = { refunded?: number | null };

/** Converted columns a list row gains when a currency is chosen. */
export type ConvertedColumns = {
  currency: string;
  amount: number | null;
  rate_match: RateMatch;
  /** The place of the transaction the record is made of among all transactions; none for one typed by hand. */
  transaction_sequence: number | null;
};

/** The values of a record its converted amounts are worked out from. */
const CONVERTED_FROM = ['date', 'original_amount', 'original_currency'] as const;

/** The earliest date of a record with converted amounts: the first day of the exchange rate history. */
export const earliestRecordDate = '1999-01-01';

/** Total of all matching rows in the chosen currency. */
export type ListSummary = {
  totalAmount: number;
  currency: string;
  unconverted: number;
  /** What the total counts when it is not the matching records: the buys of a total of the buys. */
  count?: number;
};

/**
 * Date, Original Amount, and Original Currency: the fields of every convertible table.
 * @param currencyCodes - every currency code.
 * @param now - clock that sets today's date.
 * @returns the three fields.
 */
export function convertibleFields(currencyCodes: readonly string[], now: () => Date) {
  return {
    date: new DateField('date', now).notBefore(earliestRecordDate).noFuture(),
    original_amount: new NonNegativeNumberField('original_amount'),
    original_currency: new CurrencyCodeField('original_currency', currencyCodes),
  };
}

/**
 * The fields of a convertible table whose records may be refunds: the amount takes any number, and an amount below
 * zero is a refund, money that came back.
 * @param currencyCodes - every currency code.
 * @param now - clock that sets today's date.
 * @returns the three fields.
 */
export function refundFields(currencyCodes: readonly string[], now: () => Date) {
  return {
    ...convertibleFields(currencyCodes, now),
    original_amount: new SignedNumberField('original_amount'),
    // The record of the same table a refund gives back.
    refund_of_id: new RecordIdField('refund_of').nullable(),
  };
}

/**
 * The transaction a record was made of; none for a record typed by hand. Set only when the record is made of its
 * transaction, and never changed; a file never has it.
 * @returns the field.
 */
export function transactionIdField(): RecordIdField {
  return new RecordIdField('transaction').nullable();
}

/**
 * What a table with `refundFields` says of its refunds, so `ConvertedService` keeps the link of a refund to its
 * original. `noun` and `name` are how messages name a record and a refund of the table: `expense` and `refund`.
 * `mirrored` are the columns a linked refund takes from its original and keeps equal to it.
 */
export type RefundLinking = { noun: string; name: string; mirrored: readonly string[] };

/** Why a value of a linked refund is not changed: it is the one of its original. */
export const errorFollows = (noun: string) => `Follows the linked ${noun}`;

/** Why the transaction of a record is not changed: it is set when the record is made of it. */
export const errorTransactionKept = 'The transaction of a record is not changed';

/** The export column of a record made of a transaction: the description of its transaction. No import reads it. */
export const TRANSACTION_DESCRIPTION = 'bank_description';

/** The values of a record made of a transaction that are those of the transaction, unless its table names others. */
export const LOCKED_FIELDS = ['date', 'original_currency', 'account_id'] as const;

/**
 * Type-only: the list filter `transaction` (Linked to a transaction), which the fields do not hold: the records
 * made of a transaction, or the others.
 */
export abstract class TransactionLinkFilter extends Field {
  declare readonly filterInput: boolean;
}

/**
 * Type-only: the list filter `linked`, which the fields do not hold: the records with the link they are expected to
 * have, or without it. In a table with `RefundLinking` these are the refunds with an original, or without one.
 */
export abstract class LinkedFilter extends Field {
  declare readonly filterInput: boolean;
}

/**
 * The conditions of the refunds with an original, or without one.
 * @param linked - with an original, or without.
 * @returns conditions on the columns of a table with `refundFields`.
 */
export function refundLinkConditions(linked: boolean) {
  const refund = { ranges: [{ column: 'original_amount' as const, lt: 0 }] };
  return linked ? { ...refund, notNull: ['refund_of_id' as const] } : { ...refund, filter: { refund_of_id: null } };
}

/**
 * Type-only: the list filter `refund` of a table with `refundFields`, which the fields do not hold: the refunds, or
 * the others. `ConvertedService` reads it from the sign of the amount.
 */
export abstract class RefundFilter extends Field {
  declare readonly filterInput: boolean;
}

/** Inclusive bounds of an amount; a bound left out does not limit. */
export type AmountRange = { from?: number; to?: number };

/**
 * Type-only: the list filter `amount_range`, which the fields do not hold: the records whose original amount is
 * between its bounds. `ConvertedService` reads it.
 */
export abstract class AmountRangeFilter extends Field {
  declare readonly filterInput: AmountRange;
}

/**
 * The alternatives of the records whose original amount, without its sign, is between the bounds: an amount of zero
 * or more in them, or one below zero whose opposite is in them.
 * @param range - the bounds.
 * @returns one `anyOf` group on `original_amount`.
 */
function amountRangeConditions<TRow>({ from, to }: AmountRange): ColumnConditions<TRow>[] {
  const column = 'original_amount' as keyof TRow;
  return [
    {
      ranges: [
        { column, gte: 0 },
        { column, gte: from, lte: to },
      ],
    },
    {
      ranges: [
        { column, lt: 0 },
        { column, gte: to === undefined ? undefined : -to, lte: from === undefined ? undefined : -from },
      ],
    },
  ];
}

/**
 * Description of every record: optional, up to 500 characters.
 * @returns the field.
 */
export function descriptionField(): StringField {
  return new StringField('description', 500).nullable();
}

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
 * every default currency. `list` with a default `currency` adds the converted columns. `TSummary` is what `list`
 * answers as its summary: one total by default.
 */
export abstract class ConvertedService<
  TRow extends ConvertibleRow,
  TInsert,
  TFields extends Record<string, Field>,
  TSavedElsewhere = never,
  TSummary = ListSummary,
>
  extends ImportService<TRow, TInsert, TFields, keyof TRow, TSavedElsewhere>
  implements RecordsSource
{
  protected readonly converter: Converter;
  /** Fields that make two imported records the same; rows already stored are counted. */
  protected abstract duplicateKey: readonly (keyof TInsert & keyof TFields & string)[];
  /** The date of `duplicateKey`, by whose range the stored records are read. */
  protected duplicateDate: keyof TInsert & keyof TRow & string = 'date' as keyof TInsert & keyof TRow & string;
  /** Columns `options` answers for; none by default. */
  protected optionColumns: readonly (keyof TRow & string)[] = [];
  /** Set by a table whose refunds are linked to their originals; see `RefundLinking`. */
  protected refunds?: RefundLinking;
  /** The values a record made of a transaction takes from it, and an update does not change. */
  protected lockedFields: readonly string[] = LOCKED_FIELDS;
  /**
   * Whether the `linked` filter reads the original of a refund and nothing else. False in a table where another
   * record has a link of its own, which builds the filter itself.
   */
  protected linkedByOriginal = true;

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
   * With any `currency`, the result has a `summary` of all matching rows, unless `summary` is false; in a currency that
   * is not default, every matching row is unconverted.
   * @param options - filter DTO, sort, pagination, the currency to convert into, and whether to leave out the summary.
   * @returns paginated result with totals, and the summary when a currency was given.
   */
  list(
    options: ListOptions<FilterDtoOf<TFields>, TRow & ConvertedColumns> & { currency?: string; summary?: boolean } = {},
  ): ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields> & RefundedColumn> & { summary?: TSummary } {
    const result = this.listed(options);
    return { ...result, items: this.withRefunded(result.items) };
  }

  /**
   * Adds to every listed record with refunds what they give back.
   * @param rows - listed rows.
   * @returns the rows; one with refunds also has `refunded`.
   */
  private withRefunded<R extends { id: number; original_currency: string }>(rows: R[]): (R & RefundedColumn)[] {
    if (!this.refunds || rows.length === 0) return rows;
    const listed = new Map(rows.map((row) => [row.id, row]));
    const back = new Map<number, number | null>();
    for (const refund of this.linkedRefunds()) {
      const original = listed.get(refund.refund_of_id as number);
      if (!original) continue;
      const sum = back.has(original.id) ? back.get(original.id) : 0;
      const same = refund.original_currency === original.original_currency;
      back.set(
        original.id,
        sum === null || sum === undefined || !same ? null : sum - (refund.original_amount as number),
      );
    }
    return rows.map((row) => (back.has(row.id) ? { ...row, refunded: back.get(row.id) } : row));
  }

  /** The rows of `list`, before what their refunds give back. */
  private listed(
    options: ListOptions<FilterDtoOf<TFields>, TRow & ConvertedColumns> & { currency?: string; summary?: boolean } = {},
  ): ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields>> & { summary?: TSummary } {
    const { currency, summary: withSummary = true, ...rest } = options;
    if (!this.isDefault(currency)) {
      // The converted columns are not there; sorting by one of them falls back to the default sort.
      const sortBy = this.isConvertedColumn(rest.sortBy) ? undefined : rest.sortBy;
      const result = this.onTable(() =>
        super.list({ ...rest, sortBy } as unknown as ListOptions<FilterDtoOf<TFields>, TRow>),
      );
      if (currency === undefined || !withSummary) return result;
      // Not converted into this currency: every matching row is unconverted.
      return { ...result, summary: this.unconvertedSummary(rest as FilterDtoOf<TFields>, currency, result.total) };
    }
    const page = Math.max(1, rest.page ?? 1);
    const size = Math.max(1, rest.size ?? 20);
    const filter = this.convertedFilter(rest, currency);
    const { count, summary } = this.listTotals(filter, withSummary);
    const result = this.readRepository.list(
      { ...filter, sort: this.convertedSort(rest as SortOptions<TRow>), page, size },
      count,
    );
    const items = this.foreignFields.addLabels(result.items);
    return summary === undefined ? { ...result, items } : { ...result, items, summary };
  }

  /**
   * The number of the matching rows, with their summary when it is asked for, in one read of the list view. A service
   * whose summary would take more reads may answer both from one read of its own.
   * @param filter - repository filter of the list view, with the chosen currency.
   * @param withSummary - whether the summary is asked for.
   * @returns the number of the matching rows, and the summary when it is asked for.
   */
  protected listTotals(
    filter: FilterOptions<TRow & ConvertedColumns>,
    withSummary: boolean,
  ): { count: number; summary?: TSummary } {
    const totals = this.readRepository.totals({ ...filter, column: 'amount' });
    return withSummary ? { count: totals.count, summary: this.summary(filter, totals) } : { count: totals.count };
  }

  /**
   * The summary of `list`: the sum and the unconverted count of the matching rows. A service may count otherwise.
   * @param filter - repository filter of the list view, with the chosen currency.
   * @param totals - sum and counts of the matching rows' converted amounts.
   * @returns the summary.
   */
  protected summary(
    filter: FilterOptions<TRow & ConvertedColumns>,
    totals: { sum: number; count: number; filled: number },
  ): TSummary {
    const currency = String(filter.filter?.currency);
    const summary: ListSummary = { totalAmount: totals.sum, currency, unconverted: totals.count - totals.filled };
    // A service with another summary type overrides this method and `unconvertedSummary`.
    return summary as TSummary;
  }

  /**
   * The summary of `list` in a currency the rows are not converted into: every matching row is unconverted.
   * @param filter - service filter DTO of the list.
   * @param currency - the currency asked for.
   * @param count - number of matching rows.
   * @returns the summary.
   */
  protected unconvertedSummary(filter: FilterDtoOf<TFields>, currency: string, count: number): TSummary {
    void filter;
    const summary: ListSummary = { totalAmount: 0, currency, unconverted: count };
    return summary as TSummary;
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
    this.describing =
      (columns as string[]).includes(TRANSACTION_DESCRIPTION) && !(TRANSACTION_DESCRIPTION in this.fields);
    try {
      return super.export(selection as TableSelection<FilterDtoOf<TFields>, TRow>, columns as (keyof TRow)[]);
    } finally {
      this.describing = false;
      this.exportedDescriptions = new Map();
    }
  }

  protected exportColumns(): string[] {
    return [...super.exportColumns(), 'amount', 'currency'];
  }

  /** Reads the descriptions of transactions by their ids; `createServices` passes it in. */
  private transactionDescriptions: (ids: number[]) => Map<number, string | null> = () => new Map();
  /** Whether the running export writes the column `bank_description`. */
  private describing = false;
  /** The descriptions of the transactions of the rows of the running export. */
  private exportedDescriptions = new Map<number, string | null>();

  /**
   * Gives the export what reads the descriptions of the transactions, which this service does not know.
   * @param read - the description of each of the given transactions by its id.
   */
  setTransactionsSource(read: (ids: number[]) => Map<number, string | null>): void {
    this.transactionDescriptions = read;
  }

  /** The column `bank_description` is the description of the transaction of a record. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column !== TRANSACTION_DESCRIPTION || column in this.fields) return super.formatField(column);
    return (row) =>
      row.transaction_id == null ? '' : (this.exportedDescriptions.get(row.transaction_id as number) ?? '');
  }

  /** The rows of the export; with the column `bank_description`, the descriptions of their transactions are read once. */
  protected exportRows(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const rows = this.rowsToExport(selection);
    if (this.describing) {
      const ids = (rows as Record<string, unknown>[])
        .map((row) => row.transaction_id)
        .filter((id): id is number => typeof id === 'number');
      this.exportedDescriptions =
        ids.length > 0 ? this.transactionDescriptions([...new Set(ids)]) : new Map<number, string | null>();
    }
    return rows;
  }

  /** The rows of the export: in a default currency from the list view, with the converted columns. */
  private rowsToExport(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const currency = Array.isArray(selection) ? undefined : (selection as { currency?: string }).currency;
    if (Array.isArray(selection)) return super.exportRows(selection);
    if (!this.isDefault(currency)) {
      // The converted columns are not there; sorting by one of them falls back to the default sort.
      const { sortBy } = selection as SortOptions<TRow>;
      return this.onTable(() =>
        super.exportRows({ ...selection, sortBy: this.isConvertedColumn(sortBy) ? undefined : sortBy }),
      );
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
   * Distinct values of an option column over every row of the table, whatever its year or the list's filters.
   * @param column - a column of `optionColumns`.
   * @returns the values in alphanumeric order, each once; empty for any other column.
   */
  options(column: string): string[] {
    if (!this.optionColumns.includes(column as keyof TRow & string)) return [];
    const key = column as keyof TRow;
    const rows = this.repository.export({ selection: {}, sort: [{ column: key, order: 'asc', alphanumeric: true }] });
    const values = rows.map((row) => row[key]).filter((v): v is TRow[keyof TRow] & string => typeof v === 'string');
    return [...new Set(values)];
  }

  /**
   * Writes imported records, skipping copies already stored.
   * Records have no unique key, and the same record can happen twice a day, so rows are counted: with M stored and
   * N imported rows of the same `duplicateKey` values, `max(0, N - M)` rows are kept.
   * @param rows - validated rows in file order.
   * @param onDuplicate - ignored; records are never overwritten.
   * @returns the imported count (never updated), the given rows already stored, and the inserted rows.
   */
  protected write(rows: TInsert[], onDuplicate: DuplicatePolicy): WriteCounts<TRow, TInsert> {
    void onDuplicate;
    if (rows.length === 0) return { imported: 0, updated: 0, duplicates: [], rows: [] };
    const { fresh } = this.pairWithStored(rows);
    const kept = new Set(fresh);
    const { inserted } = this.repository.insert(fresh);
    return {
      imported: inserted.length,
      updated: 0,
      duplicates: rows.filter((row) => !kept.has(row)),
      rows: inserted,
    };
  }

  /**
   * Pairs imported rows with the stored records they copy, counting rows of the same `duplicateKey` values: each
   * stored record is the copy of one imported row at most.
   * @param rows - non-empty validated rows in file order.
   * @param skip - the ids of stored records no row pairs with, such as those other rows of the same file wrote.
   * @returns the rows not yet stored, and each other row with its stored record, both in file order.
   */
  protected pairWithStored(
    rows: TInsert[],
    skip: ReadonlySet<number> = new Set(),
  ): { fresh: TInsert[]; stored: [TInsert, TRow][] } {
    const dates = rows.map((r) => (r as Record<string, string>)[this.duplicateDate]).sort();
    const stored = this.repository
      .export({
        selection: { ranges: [{ column: this.duplicateDate, gte: dates[0], lte: dates[dates.length - 1] }] },
        sort: [],
      })
      .filter((row) => !skip.has(row.id));
    const left = new Map<string, TRow[]>();
    for (const row of stored) left.set(this.signature(row), [...(left.get(this.signature(row)) ?? []), row]);
    const fresh: TInsert[] = [];
    const pairs: [TInsert, TRow][] = [];
    for (const row of rows) {
      const same = left.get(this.signature(row)) ?? [];
      const at = same.findIndex((other) => this.sameRecord(row, other));
      if (at < 0) fresh.push(row);
      else pairs.push([row, same.splice(at, 1)[0]]);
    }
    return { fresh, stored: pairs };
  }

  /**
   * Whether an imported row and a stored record of the same `duplicateKey` values are the same record. A table
   * with a value that counts only when the row gives it compares that value here.
   * @param imported - the imported row.
   * @param stored - a stored record with the same `duplicateKey` values.
   */
  protected sameRecord(imported: TInsert, stored: TRow): boolean {
    void imported;
    void stored;
    return true;
  }

  /**
   * Values that make two records the same, each compared by its field's `matchKey`.
   * @param row - stored or imported record.
   * @returns the comparison key.
   */
  private signature(row: unknown): string {
    const values = row as Record<string, unknown>;
    return JSON.stringify(this.duplicateKey.map((key) => this.fields[key].matchKey(values[key])));
  }

  /**
   * Sort chain over every column of the list view: the table's columns plus the converted ones.
   * @param sortBy - primary sort column, or undefined for the default chain.
   * @param sortOrder - direction for the primary column.
   * @returns ordered sort spec list.
   * @throws Error when `sortBy` is not a column of the list view.
   */
  protected override toRepoSort(sortBy?: keyof TRow, sortOrder?: 'asc' | 'desc'): SortSpec<TRow>[] {
    const sort = super.toRepoSort(sortBy, sortOrder, this.readRepository.columns);
    // A list from the table has no column of the view, such as the place of the transaction of a record.
    return this.listsTable ? sort.filter((spec) => this.repository.columns.includes(spec.column)) : sort;
  }

  /** Whether the list that runs reads the table, not the view with the converted columns. */
  private listsTable = false;

  /**
   * Runs a read of the table.
   * @param run - the read.
   * @returns what `run` returns.
   */
  private onTable<T>(run: () => T): T {
    const before = this.listsTable;
    this.listsTable = true;
    try {
      return run();
    } finally {
      this.listsTable = before;
    }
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
    const repo = this.toViewFilter(filter);
    return { ...repo, filter: { ...repo.filter, currency } } as FilterOptions<TRow & ConvertedColumns>;
  }

  /**
   * The service filter as options of the list view, which may filter on columns the table lacks.
   * @param filter - service filter DTO.
   * @returns the repository filter; by default the one of the table.
   */
  protected toViewFilter(filter: object): FilterOptions<TRow & ConvertedColumns> {
    return this.toRepoFilter(filter) as FilterOptions<TRow & ConvertedColumns>;
  }

  /**
   * The service filter as repository options. `refund` selects the records with an amount below zero, or the others;
   * `amount_range` the records whose original amount, without its sign, is between its bounds; `transaction` the
   * records made of a transaction, or the others.
   * @param filter - service filter DTO.
   * @returns the repository filter.
   */
  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    const {
      refund,
      amount_range: amounts,
      transaction,
      ...own
    } = (filter ?? {}) as { refund?: boolean; linked?: boolean; amount_range?: AmountRange; transaction?: boolean };
    const byOriginal = this.refunds && this.linkedByOriginal ? own.linked : undefined;
    const rest = this.refunds && this.linkedByOriginal ? { ...own, linked: undefined } : own;
    const base = super.toRepoFilter(rest as FilterDtoOf<TFields>);
    const link = (byOriginal === undefined ? {} : refundLinkConditions(byOriginal)) as unknown as FilterOptions<TRow>;
    const repo: FilterOptions<TRow> = {
      ...base,
      filter: { ...base.filter, ...link.filter } as Partial<TRow>,
      ranges: [...(base.ranges ?? []), ...(link.ranges ?? [])],
      notNull: [...(base.notNull ?? []), ...(link.notNull ?? [])],
      anyOf: [...(base.anyOf ?? []), ...(amounts ? [amountRangeConditions<TRow>(amounts)] : [])],
    };
    if (transaction !== undefined) {
      const column = 'transaction_id' as keyof TRow;
      if (transaction) repo.notNull = [...(repo.notNull ?? []), column];
      else repo.filter = { ...repo.filter, [column]: null } as Partial<TRow>;
    }
    if (refund === undefined) return repo;
    const sign = { column: 'original_amount' as keyof TRow, ...(refund ? { lt: 0 } : { gte: 0 }) };
    return { ...repo, ranges: [...(repo.ranges ?? []), sign] };
  }

  /**
   * Stores a record. A refund that names its original takes the mirrored values of it.
   * @param input - record values.
   * @returns the stored record, or the issues.
   */
  override create(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    // The date of a record made of a transaction is the date of the transaction, which is not checked against today.
    if ((input as Record<string, unknown>).transaction_id != null)
      return withoutFutureCheck(['date'], () => this.createChecked(input));
    return this.createChecked(input);
  }

  private createChecked(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    const original = this.originalOf((input as Record<string, unknown>).refund_of_id);
    if (!original) return super.create(input);
    // A value the original does not have is left out, so the new refund does not have it either.
    const mirrored = Object.entries(this.mirroredOf(original, input as Record<string, unknown>)).map(([key, value]) => [
      key,
      value ?? undefined,
    ]);
    return super.create({ ...input, ...Object.fromEntries(mirrored) } as CreateInputOf<TFields>);
  }

  /**
   * Updates a record. A refund that gets an original takes the mirrored values of it; one that keeps its original
   * keeps them, so a patch that changes one is rejected; one that stops being negative loses its original.
   * @param id - record id.
   * @param patch - partial record values.
   * @returns the updated record, or the issues.
   */
  override update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    const locked = this.lockedIssues(id, patch);
    if (locked.length > 0) return { ok: false, issues: locked };
    const linking = this.refunds;
    const stored = linking ? (this.get(id) as Record<string, unknown> | null) : null;
    if (!linking || !stored) return super.update(id, patch);
    const changes: Record<string, unknown> = { ...patch };
    if (changes.refund_of_id === undefined && stored.refund_of_id !== null) {
      const amount = typeof changes.original_amount === 'number' ? changes.original_amount : stored.original_amount;
      if ((amount as number) >= 0) changes.refund_of_id = null;
      else {
        const parsed = this.parsePatch(changes);
        const after = parsed.ok ? this.mirroredFor({ ...stored, ...parsed.data }) : [];
        // What the refund kept as its own and follows again after the change, as the institution of a refund that
        // loses its account: taken from the original, whatever the patch says of it.
        const before = this.mirroredFor(stored);
        const again = after.filter((key) => !before.includes(key));
        const followed = parsed.ok
          ? after.filter(
              (key) =>
                !again.includes(key) &&
                parsed.data[key] !== undefined &&
                this.matchKey(key, parsed.data[key]) !== this.matchKey(key, stored[key]),
            )
          : [];
        if (followed.length > 0)
          return { ok: false, issues: followed.map((field) => ({ field, message: errorFollows(linking.noun) })) };
        const original = again.length > 0 ? (this.originalOf(stored.refund_of_id) as Record<string, unknown>) : null;
        if (original) for (const key of again) changes[key] = original[key];
      }
    } else {
      const original = this.originalOf(changes.refund_of_id);
      if (original) Object.assign(changes, this.mirroredOf(original, { ...stored, ...changes }));
    }
    return super.update(id, changes);
  }

  /** Whether the write that goes on is one of a record following its transaction: nothing is locked. */
  private followsTransaction = false;

  /**
   * Runs writes of records that follow their transactions: the values they take from them are written.
   * @param run - the writes.
   * @returns what the writes return.
   */
  unlocked<T>(run: () => T): T {
    const before = this.followsTransaction;
    this.followsTransaction = true;
    try {
      return withoutFutureCheck(['date'], run);
    } finally {
      this.followsTransaction = before;
    }
  }

  /**
   * Writes the values a record made of a transaction takes from it, after the transaction changed. Not listed in
   * `methods`: `TransactionLinkService` calls it.
   * @param id - the record.
   * @param values - its new date, amount, currency, or account.
   * @returns the updated record, or the issues.
   */
  follow(id: number, values: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    return this.unlocked(() => this.update(id, values));
  }

  /** Whether the records of the table are made of transactions: the table has `transaction_id`. */
  private get linksTransactions(): boolean {
    return 'transaction_id' in this.fields;
  }

  /**
   * Why a patch is not written to a record made of a transaction: it changes a value the record takes from its
   * transaction, or the transaction itself. A value sent as it is stored changes nothing.
   * @param id - record id.
   * @param patch - partial record values.
   * @returns the issues; none for a record of no transaction, an unknown id, or a patch that does not parse.
   */
  protected lockedIssues(id: number, patch: Record<string, unknown>): Issue[] {
    if (!this.linksTransactions || this.followsTransaction) return [];
    const stored = this.get(id) as Record<string, unknown> | null;
    const parsed = stored ? this.parsePatch(patch) : null;
    if (!stored || !parsed?.ok) return [];
    const changes = (key: string) =>
      parsed.data[key] !== undefined && this.matchKey(key, parsed.data[key]) !== this.matchKey(key, stored[key]);
    if (changes('transaction_id')) return [{ field: 'transaction_id', message: errorTransactionKept }];
    if (stored.transaction_id == null) return [];
    return this.lockedFields.filter(changes).map((field) => ({ field, message: errorFollows('transaction') }));
  }

  /**
   * Runs a batch update; the records made of a transaction take the patch without the values they take from it,
   * and are counted in `locked`.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial record values.
   * @param run - the batch update of the service.
   * @returns what `run` answers, with `locked` when a record kept its locked values.
   */
  protected skippingLocked(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
    run: (
      selection: TableSelection<FilterDtoOf<TFields>, TRow>,
      patch: Partial<CreateInputOf<TFields>>,
    ) => Result<UpdateResult>,
  ): Result<UpdateResult> {
    const sent = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    // The amount too, so a change of many amounts does not take many transactions off Approved unnoticed.
    const keys: string[] = [...this.lockedFields, 'original_amount'].filter((key) => key in sent);
    if (!this.linksTransactions || keys.length === 0) return run(selection, patch);
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] }) as Record<
      string,
      unknown
    >[];
    const linked = rows.filter((row) => row.transaction_id != null).map((row) => row.id as number);
    if (linked.length === 0) return run(selection, patch);
    const free = rows.filter((row) => row.transaction_id == null).map((row) => row.id as number);
    const rest = Object.fromEntries(Object.entries(sent).filter(([key]) => !keys.includes(key)));
    const none: Result<UpdateResult> = { ok: true, data: { updated: 0 } };
    const first = free.length > 0 ? run(free, patch) : none;
    if (!first.ok) return first;
    const second = Object.keys(rest).length > 0 ? run(linked, rest as Partial<CreateInputOf<TFields>>) : none;
    if (!second.ok) return second;
    const sum = (key: 'following' | 'otherCurrency') => (first.data[key] ?? 0) + (second.data[key] ?? 0);
    return {
      ok: true,
      data: {
        updated: first.data.updated + second.data.updated,
        ...(sum('following') > 0 && { following: sum('following') }),
        ...(sum('otherCurrency') > 0 && { otherCurrency: sum('otherCurrency') }),
        locked: linked.length,
      },
    };
  }

  /**
   * Updates the selected records; an update that changes no date and no currency converts nothing. The mirrored
   * values of the refunds linked to an original are left as they are: such a refund follows its original, which the
   * same update may change. A value a refund keeps as its own, as the institution of a refund with an account, is
   * written to it.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial record values.
   * @returns the number of records updated, and `following`: the linked refunds whose mirrored values were kept.
   */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
  ): Result<UpdateResult> {
    const mirrored = this.refunds?.mirrored ?? [];
    const sent = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    const update = (rows: TableSelection<FilterDtoOf<TFields>, TRow>, changes: Partial<CreateInputOf<TFields>>) =>
      this.writing(changes, () => super.batchUpdate(rows, changes));
    if (!mirrored.some((key) => key in sent)) return update(selection, patch);
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] }) as Record<
      string,
      unknown
    >[];
    const linked = rows.filter((row) => row.refund_of_id != null);
    if (linked.length === 0) return update(selection, patch);
    const free = rows.filter((row) => row.refund_of_id == null).map((row) => row.id as number);
    // The originals first: their refunds follow them before the refunds take the rest of the patch.
    const first = update(free, patch);
    if (!first.ok) return first;
    // The refunds by the values of the patch each of them leaves to its original.
    const groups = new Map<string, { ids: number[]; kept: string[] }>();
    for (const row of linked) {
      const kept = this.mirroredFor({ ...row, ...sent }).filter((key) => key in sent);
      const group = groups.get(kept.join()) ?? { ids: [], kept };
      group.ids.push(row.id as number);
      groups.set(kept.join(), group);
    }
    let updated = first.data.updated;
    let following = 0;
    for (const { ids, kept } of groups.values()) {
      if (kept.length > 0) following += ids.length;
      const rest = Object.fromEntries(Object.entries(sent).filter(([key]) => !kept.includes(key)));
      if (Object.keys(rest).length === 0) continue;
      const result = update(ids, rest as Partial<CreateInputOf<TFields>>);
      if (!result.ok) return result;
      updated += result.data.updated;
    }
    return { ok: true, data: following > 0 ? { updated, following } : { updated } };
  }

  /** A refund is linked to a record of its table that is not a refund. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.originalIssues(row)];
  }

  /**
   * What is wrong with the original a row names.
   * @param row - record values.
   * @returns the issues; none for a row without an original, or in a table without linked refunds.
   */
  private originalIssues(row: Record<string, unknown>): Issue[] {
    const linking = this.refunds;
    const id = row.refund_of_id;
    if (!linking || typeof id !== 'number') return [];
    const issue = (message: string) => [{ field: 'refund_of_id', message }];
    const { noun, name } = linking;
    if (!((row.original_amount as number) < 0)) return issue(`Only a ${name} is linked to the ${noun} it gives back`);
    const original = this.get(id);
    if (!original) return issue(errorNotFound(id));
    if (original.original_amount < 0)
      return issue(`A ${name} is linked to ${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun} that is not a ${name}`);
    return [];
  }

  /**
   * Every refund of the table that has an original. They are few, and are read whole: a list of the ids they may
   * point at, such as the rows of a large import, would not fit one query.
   */
  private linkedRefunds(): Record<string, unknown>[] {
    return this.repository.export({
      selection: { notNull: ['refund_of_id' as keyof TRow] },
      sort: [],
    });
  }

  /** The record an id names as an original; none in a table without linked refunds. */
  private originalOf(id: unknown): TRow | null {
    return this.refunds && typeof id === 'number' ? this.get(id) : null;
  }

  /**
   * The columns a linked refund takes from its original: the mirrored ones, unless a table keeps one of them the
   * refund's own, as the institution of a refund that has an account.
   * @param refund - the values of the refund.
   * @returns the columns.
   */
  protected mirroredFor(refund: Record<string, unknown>): readonly string[] {
    void refund;
    return this.refunds?.mirrored ?? [];
  }

  /** The values a refund takes from its original. */
  private mirroredOf(original: TRow, refund: Record<string, unknown>): Record<string, unknown> {
    const row = original as Record<string, unknown>;
    return Object.fromEntries(this.mirroredFor(refund).map((key) => [key, row[key]]));
  }

  /**
   * Makes the refunds of written records follow them: the refunds of an original take its mirrored values as they
   * are stored, and the refunds of a record that became a refund itself lose it.
   * @param rows - the written rows.
   */
  protected followRefunds(rows: TRow[]): void {
    const linking = this.refunds;
    if (!linking || rows.length === 0) return;
    const ids = new Set(rows.map((row) => row.id));
    const refunds = this.linkedRefunds().filter((refund) => ids.has(refund.refund_of_id as number));
    if (refunds.length === 0) return;
    // The originals as they are stored now, not as the caller has them: a service that corrects the rows of a
    // write after it, such as a tax that loses its record, hands on rows from before its correction.
    const stored = this.repository.export({
      selection: [...new Set(refunds.map((refund) => refund.refund_of_id as number))],
      sort: [],
    });
    const written = new Map(stored.map((row) => [row.id, row]));
    const unlinked: number[] = [];
    const behind: Record<string, unknown>[] = [];
    for (const refund of refunds) {
      const original = written.get(refund.refund_of_id as number);
      if (!original) continue;
      if (original.original_amount < 0) unlinked.push(refund.id as number);
      else if (this.mirroredFor(refund).some((key) => refund[key] !== (original as Record<string, unknown>)[key]))
        behind.push(refund);
    }
    if (unlinked.length > 0) this.repository.update(unlinked, { refund_of_id: null } as unknown as Partial<TInsert>);
    for (const refund of behind) {
      const original = written.get(refund.refund_of_id as number) as TRow;
      this.repository.update([refund.id as number], this.mirroredOf(original, refund) as Partial<TInsert>);
    }
  }

  /**
   * Makes written refunds follow their originals: a linked refund takes the mirrored values it does not have, as
   * the institution of a refund that lost its account in a batch update.
   * @param ids - ids of the written records; those that are no linked refunds are left.
   */
  protected followOriginals(ids: number[]): void {
    if (!this.refunds || ids.length === 0) return;
    const refunds = (this.repository.export({ selection: ids, sort: [] }) as Record<string, unknown>[]).filter(
      (row) => row.refund_of_id != null,
    );
    if (refunds.length === 0) return;
    const originals = new Map(
      this.repository
        .export({ selection: [...new Set(refunds.map((refund) => refund.refund_of_id as number))], sort: [] })
        .map((row) => [row.id, row]),
    );
    for (const refund of refunds) {
      const original = originals.get(refund.refund_of_id as number);
      if (!original) continue;
      const values = this.mirroredOf(original, refund);
      if (Object.entries(values).some(([key, value]) => refund[key] !== value))
        this.repository.update([refund.id as number], values as Partial<TInsert>);
    }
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
    this.followRefunds(rows);
    if (this.keepsConverted) return;
    const lacking = this.converter.refresh(rows);
    if (lacking.length > 0) {
      // In the background: a download that fails, also one answered after the database closed, is only logged.
      this.rates.ensure(lacking).catch((err: unknown) => log.error(`Rates download failed: ${String(err)}`));
    }
  }

  /** Whether the write that goes on leaves the converted amounts as they are. */
  protected keepsConverted = false;

  /**
   * Runs a write of the given values. A record is converted by its date, amount, and currency: a write that gives
   * none of them leaves the converted amounts as they are.
   * @param patch - the values the write gives.
   * @param run - the write.
   * @returns what the write returns.
   */
  protected writing<T>(patch: Record<string, unknown>, run: () => T): T {
    this.keepsConverted = !CONVERTED_FROM.some((key) => patch[key] !== undefined);
    try {
      return run();
    } finally {
      this.keepsConverted = false;
    }
  }
}
