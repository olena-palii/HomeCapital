import type { ColumnConditions, FilterOptions, ListResult, RateMatch, ReadRepository, Repository, SortSpec } from '@db';
import { log } from '@logger';
import { ImportService } from './service';
import { DEFAULT_PAGE_SIZE } from './service';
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

type SortOptions<T> = { sortBy?: keyof T; sortOrder?: 'asc' | 'desc' };

export type RefundedColumn = { refunded?: number | null };

export type ConvertedColumns = {
  currency: string;
  amount: number | null;
  rate_match: RateMatch;
  transaction_sequence: number | null;
};

const CONVERTED_FROM = ['date', 'original_amount', 'original_currency'] as const;

const FIRST_DAY_OF_RATE_HISTORY = '1999-01-01';

export const earliestRecordDate = FIRST_DAY_OF_RATE_HISTORY;

export type ListSummary = {
  totalAmount: number;
  currency: string;
  unconverted: number;
  count?: number;
};

export function convertibleFields(currencyCodes: readonly string[], now: () => Date) {
  return {
    date: new DateField('date', now).notBefore(earliestRecordDate).noFuture(),
    original_amount: new NonNegativeNumberField('original_amount'),
    original_currency: new CurrencyCodeField('original_currency', currencyCodes),
  };
}

export function refundFields(currencyCodes: readonly string[], now: () => Date) {
  return {
    ...convertibleFields(currencyCodes, now),
    original_amount: new SignedNumberField('original_amount'),
    refund_of_id: new RecordIdField('refund_of').nullable(),
  };
}

export function transactionIdField(): RecordIdField {
  return new RecordIdField('transaction').nullable();
}

export type RefundLinking = { noun: string; name: string; mirrored: readonly string[] };

export const errorFollows = (noun: string) => `Follows the linked ${noun}`;

export const errorTransactionKept = 'The transaction of a record is not changed';

export const TRANSACTION_DESCRIPTION = 'bank_description';

export const LOCKED_FIELDS = ['date', 'original_currency', 'account_id'] as const;

export abstract class TransactionLinkFilter extends Field {
  declare readonly filterInput: boolean;
}

export abstract class LinkedFilter extends Field {
  declare readonly filterInput: boolean;
}

export function refundLinkConditions(linked: boolean) {
  const refund = { ranges: [{ column: 'original_amount' as const, lt: 0 }] };
  return linked ? { ...refund, notNull: ['refund_of_id' as const] } : { ...refund, filter: { refund_of_id: null } };
}

export abstract class RefundFilter extends Field {
  declare readonly filterInput: boolean;
}

export type AmountRange = { from?: number; to?: number };

export abstract class AmountRangeFilter extends Field {
  declare readonly filterInput: AmountRange;
}

function unsignedAmountBetweenConditions<TRow>({ from, to }: AmountRange): ColumnConditions<TRow>[] {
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

export function descriptionField(): StringField {
  return new StringField('description', 500).nullable();
}

export interface RatesSource extends StoredRates {
  onRatesChanged(listener: (changes: RateChange[]) => void): void;
  ensure(needs: RateChange[]): Promise<void>;
}

export type LackingRate = RateChange & { match: Exclude<RateMatch, 'exact'> };

const LACKING_MATCHES: readonly LackingRate['match'][] = ['nearest', 'cross', 'missing'];

export interface RecordsSource {
  earliestDate(): string | null;
  rateMatches(): { currency: string; match: RateMatch }[];
  lackingRates(): LackingRate[];
}

export interface DefaultCurrencies {
  defaultCodes(): string[];
  onDefaultAdded(listener: (code: string) => void): void;
  onDefaultsChanged(listener: () => void): void;
}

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
  protected abstract duplicateKey: readonly (keyof TInsert & keyof TFields & string)[];
  protected duplicateDate: keyof TInsert & keyof TRow & string = 'date' as keyof TInsert & keyof TRow & string;
  protected optionColumns: readonly (keyof TRow & string)[] = [];
  protected refunds?: RefundLinking;
  protected lockedFields: readonly string[] = LOCKED_FIELDS;
  protected linkedByOriginal = true;

  constructor(
    repository: Repository<TRow, TInsert>,
    protected readonly readRepository: ReadRepository<TRow & ConvertedColumns>,
    private readonly convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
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

  earliestDate(): string | null {
    return this.repository.min('date');
  }

  lackingRates(): LackingRate[] {
    const defaults = this.defaultCurrencies.defaultCodes();
    return this.convertedRepository
      .distinct(['date', 'original_currency', 'currency', 'rate_match'], {
        oneOf: [
          { column: 'rate_match', values: LACKING_MATCHES },
          { column: 'currency', values: defaults },
        ],
      })
      .sort((a, b) => defaults.indexOf(a.currency) - defaults.indexOf(b.currency))
      .map((row) => ({
        date: row.date,
        from: row.original_currency,
        to: row.currency,
        match: row.rate_match as LackingRate['match'],
      }));
  }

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

  list(
    options: ListOptions<FilterDtoOf<TFields>, TRow & ConvertedColumns> & { currency?: string; summary?: boolean } = {},
  ): ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields> & RefundedColumn> & { summary?: TSummary } {
    const result = this.listWithoutRefunded(options);
    return { ...result, items: this.withRefunded(result.items) };
  }

  private withRefunded<R extends { id: number; original_currency: string }>(rows: R[]): (R & RefundedColumn)[] {
    if (!this.refunds || rows.length === 0) return rows;
    const listed = new Map(rows.map((row) => [row.id, row]));
    const back = new Map<number, number | null>();
    for (const refund of this.allLinkedRefunds()) {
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

  private listWithoutRefunded(
    options: ListOptions<FilterDtoOf<TFields>, TRow & ConvertedColumns> & { currency?: string; summary?: boolean } = {},
  ): ListResult<TRow & Partial<ConvertedColumns> & LabelsOf<TFields>> & { summary?: TSummary } {
    const { currency, summary: withSummary = true, ...rest } = options;
    if (!this.isDefaultCurrency(currency)) {
      const result = this.whileReadingTable(() =>
        super.list({ ...rest, sortBy: this.sortByOrDefaultOnTable(rest.sortBy) } as unknown as ListOptions<
          FilterDtoOf<TFields>,
          TRow
        >),
      );
      if (currency === undefined || !withSummary) return result;
      return { ...result, summary: this.unconvertedSummary(rest as FilterDtoOf<TFields>, currency, result.total) };
    }
    const page = Math.max(1, rest.page ?? 1);
    const size = Math.max(1, rest.size ?? DEFAULT_PAGE_SIZE);
    const filter = this.convertedFilter(rest, currency);
    const { count, summary } = this.listTotals(filter, withSummary);
    const result = this.readRepository.list(
      { ...filter, sort: this.convertedSort(rest as SortOptions<TRow>), page, size },
      count,
    );
    const items = this.foreignFields.addLabels(result.items);
    return summary === undefined ? { ...result, items } : { ...result, items, summary };
  }

  protected listTotals(
    filter: FilterOptions<TRow & ConvertedColumns>,
    withSummary: boolean,
  ): { count: number; summary?: TSummary } {
    const totals = this.readRepository.totals({ ...filter, column: 'amount' });
    return withSummary ? { count: totals.count, summary: this.summary(filter, totals) } : { count: totals.count };
  }

  protected summary(
    filter: FilterOptions<TRow & ConvertedColumns>,
    totals: { sum: number; count: number; filled: number },
  ): TSummary {
    const currency = String(filter.filter?.currency);
    const summary: ListSummary = { totalAmount: totals.sum, currency, unconverted: totals.count - totals.filled };
    return summary as TSummary;
  }

  protected unconvertedSummary(filter: FilterDtoOf<TFields>, currency: string, count: number): TSummary {
    void filter;
    const summary: ListSummary = { totalAmount: 0, currency, unconverted: count };
    return summary as TSummary;
  }

  export(
    selection: TableSelection<FilterDtoOf<TFields> & { currency?: string }, TRow & ConvertedColumns>,
    columns: (keyof TRow | 'amount' | 'currency')[],
  ): Result<string[][]> {
    this.exportWritesTransactionDescriptions =
      (columns as string[]).includes(TRANSACTION_DESCRIPTION) && !(TRANSACTION_DESCRIPTION in this.fields);
    try {
      return super.export(selection as TableSelection<FilterDtoOf<TFields>, TRow>, columns as (keyof TRow)[]);
    } finally {
      this.exportWritesTransactionDescriptions = false;
      this.transactionDescriptionsOfExport = new Map();
    }
  }

  protected exportColumns(): string[] {
    return [...super.exportColumns(), 'amount', 'currency'];
  }

  private readTransactionDescriptions: (ids: number[]) => Map<number, string | null> = () => new Map();
  private exportWritesTransactionDescriptions = false;
  private transactionDescriptionsOfExport = new Map<number, string | null>();

  setTransactionsSource(readDescriptions: (ids: number[]) => Map<number, string | null>): void {
    this.readTransactionDescriptions = readDescriptions;
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column !== TRANSACTION_DESCRIPTION || column in this.fields) return super.formatField(column);
    return (row) =>
      row.transaction_id == null ? '' : (this.transactionDescriptionsOfExport.get(row.transaction_id as number) ?? '');
  }

  protected exportRows(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const rows = this.rowsToExport(selection);
    if (this.exportWritesTransactionDescriptions) {
      const ids = (rows as Record<string, unknown>[])
        .map((row) => row.transaction_id)
        .filter((id): id is number => typeof id === 'number');
      this.transactionDescriptionsOfExport =
        ids.length > 0 ? this.readTransactionDescriptions([...new Set(ids)]) : new Map<number, string | null>();
    }
    return rows;
  }

  private rowsToExport(selection: TableSelection<FilterDtoOf<TFields>, TRow>): object[] {
    const currency = Array.isArray(selection) ? undefined : (selection as { currency?: string }).currency;
    if (Array.isArray(selection)) return super.exportRows(selection);
    if (!this.isDefaultCurrency(currency)) {
      const { sortBy } = selection as SortOptions<TRow>;
      return this.whileReadingTable(() =>
        super.exportRows({ ...selection, sortBy: this.sortByOrDefaultOnTable(sortBy) }),
      );
    }
    const { excludeIds, ...rest } = selection as FilterDtoOf<TFields> & SortOptions<TRow> & { excludeIds?: number[] };
    return this.readRepository.export({
      selection: { ...this.convertedFilter(rest, currency), excludeIds },
      sort: this.convertedSort(rest),
    });
  }

  originalCurrencies(): string[] {
    const codes = this.repository.distinct(['original_currency']).map((r) => r.original_currency);
    const defaults = this.defaultCurrencies.defaultCodes();
    return [
      ...defaults.filter((code) => codes.includes(code)),
      ...codes.filter((code) => !defaults.includes(code)).sort(),
    ];
  }

  options(column: string): string[] {
    if (!this.optionColumns.includes(column as keyof TRow & string)) return [];
    const key = column as keyof TRow;
    const rows = this.repository.export({ selection: {}, sort: [{ column: key, order: 'asc', alphanumeric: true }] });
    const values = rows.map((row) => row[key]).filter((v): v is TRow[keyof TRow] & string => typeof v === 'string');
    return [...new Set(values)];
  }

  protected write(rows: TInsert[], ignoredOnDuplicate: DuplicatePolicy): WriteCounts<TRow, TInsert> {
    void ignoredOnDuplicate;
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

  protected pairWithStored(
    rows: TInsert[],
    storedIdsToSkip: ReadonlySet<number> = new Set(),
  ): { fresh: TInsert[]; stored: [TInsert, TRow][] } {
    const dates = rows.map((r) => (r as Record<string, string>)[this.duplicateDate]).sort();
    const stored = this.repository
      .export({
        selection: { ranges: [{ column: this.duplicateDate, gte: dates[0], lte: dates[dates.length - 1] }] },
        sort: [],
      })
      .filter((row) => !storedIdsToSkip.has(row.id));
    const left = new Map<string, TRow[]>();
    for (const row of stored)
      left.set(this.duplicateSignature(row), [...(left.get(this.duplicateSignature(row)) ?? []), row]);
    const fresh: TInsert[] = [];
    const pairs: [TInsert, TRow][] = [];
    for (const row of rows) {
      const same = left.get(this.duplicateSignature(row)) ?? [];
      const at = same.findIndex((other) => this.sameRecord(row, other));
      if (at < 0) fresh.push(row);
      else pairs.push([row, same.splice(at, 1)[0]]);
    }
    return { fresh, stored: pairs };
  }

  protected sameRecord(imported: TInsert, stored: TRow): boolean {
    void imported;
    void stored;
    return true;
  }

  private duplicateSignature(row: unknown): string {
    const values = row as Record<string, unknown>;
    return JSON.stringify(this.duplicateKey.map((key) => this.fields[key].matchKey(values[key])));
  }

  protected override toRepoSort(sortBy?: keyof TRow, sortOrder?: 'asc' | 'desc'): SortSpec<TRow>[] {
    const sort = super.toRepoSort(sortBy, sortOrder, this.readRepository.columns);
    return this.readingTable ? this.withoutViewOnlyColumns(sort) : sort;
  }

  private withoutViewOnlyColumns(sort: SortSpec<TRow>[]): SortSpec<TRow>[] {
    return sort.filter((spec) => this.repository.columns.includes(spec.column));
  }

  private readingTable = false;

  private whileReadingTable<T>(run: () => T): T {
    const before = this.readingTable;
    this.readingTable = true;
    try {
      return run();
    } finally {
      this.readingTable = before;
    }
  }

  private sortByOrDefaultOnTable<K extends PropertyKey>(sortBy: K | undefined): K | undefined {
    return this.isConvertedColumn(sortBy) ? undefined : sortBy;
  }

  private isConvertedColumn(column: PropertyKey | undefined): boolean {
    return (
      column !== undefined &&
      !this.repository.columns.includes(column as keyof TRow) &&
      this.readRepository.columns.includes(column as keyof (TRow & ConvertedColumns))
    );
  }

  private isDefaultCurrency(currency: string | undefined): currency is string {
    return currency !== undefined && this.defaultCurrencies.defaultCodes().includes(currency);
  }

  private convertedFilter(filter: object, currency: string) {
    const repo = this.toViewFilter(filter);
    return { ...repo, filter: { ...repo.filter, currency } } as FilterOptions<TRow & ConvertedColumns>;
  }

  protected toViewFilter(filter: object): FilterOptions<TRow & ConvertedColumns> {
    return this.toRepoFilter(filter) as FilterOptions<TRow & ConvertedColumns>;
  }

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
      anyOf: [...(base.anyOf ?? []), ...(amounts ? [unsignedAmountBetweenConditions<TRow>(amounts)] : [])],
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

  override create(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    const datedByItsTransaction = (input as Record<string, unknown>).transaction_id != null;
    if (datedByItsTransaction) return withoutFutureCheck(['date'], () => this.createChecked(input));
    return this.createChecked(input);
  }

  private createChecked(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    const original = this.originalOf((input as Record<string, unknown>).refund_of_id);
    if (!original) return super.create(input);
    const mirroredLeavingOutEmpty = Object.entries(this.mirroredOf(original, input as Record<string, unknown>)).map(
      ([key, value]) => [key, value ?? undefined],
    );
    return super.create({ ...input, ...Object.fromEntries(mirroredLeavingOutEmpty) } as CreateInputOf<TFields>);
  }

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
        const followedAfter = parsed.ok ? this.mirroredFor({ ...stored, ...parsed.data }) : [];
        const followedBefore = this.mirroredFor(stored);
        const followedAgain = followedAfter.filter((key) => !followedBefore.includes(key));
        const changedFollowedValues = parsed.ok
          ? followedAfter.filter(
              (key) =>
                !followedAgain.includes(key) &&
                parsed.data[key] !== undefined &&
                this.matchKey(key, parsed.data[key]) !== this.matchKey(key, stored[key]),
            )
          : [];
        if (changedFollowedValues.length > 0)
          return {
            ok: false,
            issues: changedFollowedValues.map((field) => ({ field, message: errorFollows(linking.noun) })),
          };
        const original =
          followedAgain.length > 0 ? (this.originalOf(stored.refund_of_id) as Record<string, unknown>) : null;
        if (original) for (const key of followedAgain) changes[key] = original[key];
      }
    } else {
      const original = this.originalOf(changes.refund_of_id);
      if (original) Object.assign(changes, this.mirroredOf(original, { ...stored, ...changes }));
    }
    return super.update(id, changes);
  }

  private writesValuesOfTransaction = false;

  unlocked<T>(run: () => T): T {
    const before = this.writesValuesOfTransaction;
    this.writesValuesOfTransaction = true;
    try {
      return withoutFutureCheck(['date'], run);
    } finally {
      this.writesValuesOfTransaction = before;
    }
  }

  follow(id: number, values: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    return this.unlocked(() => this.update(id, values));
  }

  private get linksTransactions(): boolean {
    return 'transaction_id' in this.fields;
  }

  protected lockedIssues(id: number, patch: Record<string, unknown>): Issue[] {
    if (!this.linksTransactions || this.writesValuesOfTransaction) return [];
    const stored = this.get(id) as Record<string, unknown> | null;
    const parsed = stored ? this.parsePatch(patch) : null;
    if (!stored || !parsed?.ok) return [];
    const changes = (key: string) =>
      parsed.data[key] !== undefined && this.matchKey(key, parsed.data[key]) !== this.matchKey(key, stored[key]);
    if (changes('transaction_id')) return [{ field: 'transaction_id', message: errorTransactionKept }];
    if (stored.transaction_id == null) return [];
    return this.lockedFields.filter(changes).map((field) => ({ field, message: errorFollows('transaction') }));
  }

  protected skippingLocked(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
    run: (
      selection: TableSelection<FilterDtoOf<TFields>, TRow>,
      patch: Partial<CreateInputOf<TFields>>,
    ) => Result<UpdateResult>,
  ): Result<UpdateResult> {
    const sent = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    const keptByLinkedRecords: string[] = [...this.lockedFields, 'original_amount'].filter((key) => key in sent);
    if (!this.linksTransactions || keptByLinkedRecords.length === 0) return run(selection, patch);
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] }) as Record<
      string,
      unknown
    >[];
    const linked = rows.filter((row) => row.transaction_id != null).map((row) => row.id as number);
    if (linked.length === 0) return run(selection, patch);
    const notLinked = rows.filter((row) => row.transaction_id == null).map((row) => row.id as number);
    const rest = Object.fromEntries(Object.entries(sent).filter(([key]) => !keptByLinkedRecords.includes(key)));
    const none: Result<UpdateResult> = { ok: true, data: { updated: 0 } };
    const notLinkedResult = notLinked.length > 0 ? run(notLinked, patch) : none;
    if (!notLinkedResult.ok) return notLinkedResult;
    const linkedResult = Object.keys(rest).length > 0 ? run(linked, rest as Partial<CreateInputOf<TFields>>) : none;
    if (!linkedResult.ok) return linkedResult;
    const sum = (key: 'following' | 'otherCurrency') =>
      (notLinkedResult.data[key] ?? 0) + (linkedResult.data[key] ?? 0);
    return {
      ok: true,
      data: {
        updated: notLinkedResult.data.updated + linkedResult.data.updated,
        ...(sum('following') > 0 && { following: sum('following') }),
        ...(sum('otherCurrency') > 0 && { otherCurrency: sum('otherCurrency') }),
        locked: linked.length,
      },
    };
  }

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
    const originalsAndUnlinked = rows.filter((row) => row.refund_of_id == null).map((row) => row.id as number);
    const originalsFirst = update(originalsAndUnlinked, patch);
    if (!originalsFirst.ok) return originalsFirst;
    const refundsByValuesLeftToOriginal = new Map<string, { ids: number[]; kept: string[] }>();
    for (const row of linked) {
      const kept = this.mirroredFor({ ...row, ...sent }).filter((key) => key in sent);
      const group = refundsByValuesLeftToOriginal.get(kept.join()) ?? { ids: [], kept };
      group.ids.push(row.id as number);
      refundsByValuesLeftToOriginal.set(kept.join(), group);
    }
    let updated = originalsFirst.data.updated;
    let following = 0;
    for (const { ids, kept } of refundsByValuesLeftToOriginal.values()) {
      if (kept.length > 0) following += ids.length;
      const rest = Object.fromEntries(Object.entries(sent).filter(([key]) => !kept.includes(key)));
      if (Object.keys(rest).length === 0) continue;
      const result = update(ids, rest as Partial<CreateInputOf<TFields>>);
      if (!result.ok) return result;
      updated += result.data.updated;
    }
    return { ok: true, data: following > 0 ? { updated, following } : { updated } };
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.originalIssues(row)];
  }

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

  private allLinkedRefunds(): Record<string, unknown>[] {
    return this.repository.export({
      selection: { notNull: ['refund_of_id' as keyof TRow] },
      sort: [],
    });
  }

  private originalOf(id: unknown): TRow | null {
    return this.refunds && typeof id === 'number' ? this.get(id) : null;
  }

  protected mirroredFor(refund: Record<string, unknown>): readonly string[] {
    void refund;
    return this.refunds?.mirrored ?? [];
  }

  private mirroredOf(original: TRow, refund: Record<string, unknown>): Record<string, unknown> {
    const row = original as Record<string, unknown>;
    return Object.fromEntries(this.mirroredFor(refund).map((key) => [key, row[key]]));
  }

  protected followRefunds(rows: TRow[]): void {
    const linking = this.refunds;
    if (!linking || rows.length === 0) return;
    const ids = new Set(rows.map((row) => row.id));
    const refunds = this.allLinkedRefunds().filter((refund) => ids.has(refund.refund_of_id as number));
    if (refunds.length === 0) return;
    const originalsAsStoredNow = this.repository.export({
      selection: [...new Set(refunds.map((refund) => refund.refund_of_id as number))],
      sort: [],
    });
    const written = new Map(originalsAsStoredNow.map((row) => [row.id, row]));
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

  private convertedSort(options: SortOptions<TRow>): SortSpec<TRow & ConvertedColumns>[] {
    return this.toRepoSort(options.sortBy, options.sortOrder).map((spec) =>
      spec.column === 'amount' ? { ...spec, nulls: 'last' as const } : spec,
    );
  }

  protected afterWrite(rows: TRow[]): void {
    this.followRefunds(rows);
    if (this.keepsConverted) return;
    const lacking = this.converter.refresh(rows);
    if (lacking.length > 0) this.fetchRatesInBackgroundLoggingFailure(lacking);
  }

  private fetchRatesInBackgroundLoggingFailure(lacking: RateChange[]): void {
    this.rates.ensure(lacking).catch((err: unknown) => log.error(`Rates download failed: ${String(err)}`));
  }

  protected keepsConverted = false;

  protected writing<T>(patch: Record<string, unknown>, run: () => T): T {
    const outer = this.keepsConverted;
    this.keepsConverted = !CONVERTED_FROM.some((key) => patch[key] !== undefined);
    try {
      return run();
    } finally {
      this.keepsConverted = outer;
    }
  }
}
