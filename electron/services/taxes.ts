import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import { taxBases, taxTypes } from '@db';
import type { FilterOptions, ReadRepository, Repository, SortSpec, TaxBase, taxes } from '@db';
import {
  BooleanField,
  CatalogCodeField,
  refundFields,
  transactionIdField,
  descriptionField,
  EnumField,
  errorFollows,
  Field,
  TRANSACTION_DESCRIPTION,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  FieldsOf,
  FilterDtoOf,
  RefundFilter,
  Result,
  UpdateResult,
  AmountRangeFilter,
  TransactionLinkFilter,
} from './core';
import type { CatalogService } from './catalogs';
import { externalAccountField } from './record-accounts';
import type { AccountTypeFilter, AccountInstitutionFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { FEE_COLUMNS, FeeLinks, feeRecordFields, recordBaseOf, linkValues } from './fee-links';
import type { FeeRecordTable, LinkedFilter } from './fee-links';
import type { RateService } from './rates';
import { WithheldFeeService } from './withheld-fees';

/** The earliest year of a tax: the first year of the exchange rate history. */
const EARLIEST_YEAR = 1999;

/**
 * The year a tax was paid for: a whole number from 1999 to the current year, optional. A blank value or `null` is no
 * year.
 */
export class YearField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: number[];

  /**
   * @param name - field name used in error messages.
   * @param now - clock that sets the current year.
   */
  constructor(name: string, now: () => Date) {
    const schema = z
      .number({ error: (i) => `Invalid ${name}: ${String(i.input).trim()}. Expected format: YYYY` })
      .int({ error: (i) => `Invalid ${name}: ${String(i.input).trim()}. Expected format: YYYY` })
      .refine((year) => year >= EARLIEST_YEAR && year <= now().getFullYear(), {
        error: () => `Year must be from ${EARLIEST_YEAR} to ${now().getFullYear()}`,
      });
    const read = (v: unknown): unknown => {
      if (v == null) return undefined;
      if (typeof v !== 'string') return v;
      const text = v.trim();
      return text === '' ? undefined : /^\d+$/.test(text) ? Number(text) : text;
    };
    super(z.preprocess(read, schema), z.preprocess(read, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

/** Type-only: the list filter `yearBy`, which the fields do not hold; see `TaxService`. */
abstract class YearByFilter extends Field {
  declare readonly filterInput: 'date' | 'tax_year';
}

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  countries: CatalogService,
  now: () => Date,
) =>
  ({
    // A tax with an amount below zero is a tax return.
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    // No country is `null`; a blank country is none.
    country: new CatalogCodeField('country', countries.codes()).nullable(),
    // A tax without a type is `unknown`.
    type: new EnumField('type', taxTypes).default('unknown'),
    // A tax without a base is `unknown`.
    base: new EnumField('base', taxBases).default('unknown'),
    // A tax that does not say so is not a withholding tax.
    withheld: new BooleanField('withheld').optional(),
    // No year is `null`: the year of the date.
    year: new YearField('year', now).nullable(),
    account_id: externalAccountField(accounts),
    // A tax that does not say so is not External.
    external: new BooleanField('external').optional(),
    description: descriptionField(),
    ...feeRecordFields(),
  }) as const satisfies FieldsOf<Omit<TaxDto, 'tax_year'>>;

type Fields = ReturnType<typeof fields> & { account_type: AccountTypeFilter; institution_id: AccountInstitutionFilter };
/**
 * The fields and the `yearBy`, `linked`, `refund`, and `amount_range` list filters. They are not fields of a tax, so `fields` does
 * not hold them: they are only typed here, so the filter DTO of the list, export, and batch calls names them.
 */
type TaxFields = Fields & {
  yearBy: YearByFilter;
  linked: LinkedFilter;
  refund: RefundFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'institution',
  'account_type',
  'account',
  'last_four',
  'external',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'country',
  'type',
  'base',
  'withheld',
  'year',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type TaxDto = InferSelectModel<typeof taxes>;
export type TaxInsert = InferInsertModel<typeof taxes>;
export type TaxField = keyof TaxDto;
export type TaxListRow = TaxDto & ConvertedColumns;

export class TaxService extends WithheldFeeService<TaxDto, TaxInsert, TaxFields> {
  protected readonly recordsName = 'Taxes';
  // `yearBy`, `linked`, and `refund` are only filters, so the object does not hold them.
  protected fields: TaxFields;
  /** A return is linked to the tax it gives back, and keeps these values equal to it. */
  protected override refunds = {
    noun: 'tax',
    name: 'return',
    mirrored: ['type', 'base', 'country', 'year', 'withheld', ...FEE_COLUMNS],
  };
  // A fee that is not a refund has a link of its own: the record it was charged on.
  protected override linkedByOriginal = false;
  protected readonly links = new FeeLinks('tax');
  // A tax that does not say so is not a withholding tax.
  protected readonly withheldByDefault = false;
  /** Fields that make two taxes the same payment when importing. */
  protected duplicateKey = [
    'date',
    'original_amount',
    'original_currency',
    'country',
    'type',
    'year',
    'description',
  ] as const;
  protected optionColumns = ['country'] as const;
  protected searchColumns: TaxField[] = ['date', 'original_amount', 'country', 'description'];
  protected get batchFields(): string[] {
    return [
      'date',
      'account_id',
      'external',
      'year',
      'original_currency',
      'country',
      'type',
      'base',
      'withheld',
      'description',
    ];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort: SortSpec<TaxDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<TaxDto, TaxInsert>,
    readRepository: ReadRepository<TaxListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    countries: CatalogService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      countries,
      this.now,
    ) as TaxFields;
  }

  /**
   * Stores a tax. A tax linked to a record that gives a base takes it, and no other base.
   * @param input - tax values.
   * @returns the stored tax, or the issues.
   */
  override create(input: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['create']>[0]) {
    const base = this.recordBase(input);
    if (!base) return super.create(input);
    if (this.changesBase((input as { base?: unknown }).base, base)) return followsRecord();
    return super.create({ ...input, base });
  }

  /**
   * Updates a tax. A tax left linked to a record that gives a base takes it, and no other base.
   * @param id - tax id.
   * @param patch - partial tax values.
   * @returns the updated tax, or the issues.
   */
  override update(id: number, patch: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['update']>[1]) {
    const stored = this.get(id);
    const parsed = this.parsePatch(patch);
    if (!stored || !parsed.ok) return super.update(id, patch);
    const after = { ...stored, ...parsed.data };
    // A return that stops being one loses its original, as `ConvertedService.update` decides, and keeps its record.
    const amount = typeof after.original_amount === 'number' ? after.original_amount : stored.original_amount;
    if (parsed.data.refund_of_id === undefined && stored.refund_of_id !== null && amount >= 0)
      after.refund_of_id = null;
    // A tax that stops being withheld loses its record.
    const base = after.withheld || after.external ? this.recordBase(after) : null;
    if (!base) return super.update(id, patch);
    if (this.changesBase(parsed.data.base, base)) return followsRecord();
    return super.update(id, { ...patch, base });
  }

  /**
   * Updates the selected taxes. A tax linked to a record that gives a base keeps it: it takes the rest of the patch
   * and is counted in `fromRecord`; a tax return keeps it in `following`.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial tax values.
   * @returns the number of taxes updated, `following`: the returns that kept their mirrored values, and `fromRecord`:
   * the taxes linked to a record that kept their base.
   */
  override batchUpdate(
    selection: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['batchUpdate']>[0],
    patch: Parameters<WithheldFeeService<TaxDto, TaxInsert, TaxFields>['batchUpdate']>[1],
  ): Result<UpdateResult> {
    if (patch.base === undefined) return super.batchUpdate(selection, patch);
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return super.batchUpdate(selection, patch);
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
    // Decided by the tax as the update leaves it: one that stops being withheld loses its record.
    const keeps = (row: TaxDto) => {
      const after = { ...row, ...parsed.data };
      return (after.withheld || after.external) && this.recordBase(row) !== null;
    };
    const linked = rows.filter(keeps).map((row) => row.id);
    if (linked.length === 0) return super.batchUpdate(selection, patch);
    const free = rows.filter((row) => !keeps(row)).map((row) => row.id);
    const rest = { ...patch, base: undefined };
    const none: Result<UpdateResult> = { ok: true, data: { updated: 0 } };
    // Run with no taxes too: it checks the patch, and an empty list changes nothing.
    const first = super.batchUpdate(free, patch);
    if (!first.ok) return first;
    const second = Object.values(rest).some((value) => value !== undefined) ? super.batchUpdate(linked, rest) : none;
    if (!second.ok) return second;
    const sum = (key: keyof UpdateResult) => (first.data[key] ?? 0) + (second.data[key] ?? 0);
    return {
      ok: true,
      data: {
        updated: sum('updated'),
        ...(sum('following') > 0 && { following: sum('following') }),
        fromRecord: linked.length,
        ...(sum('otherCurrency') > 0 && { otherCurrency: sum('otherCurrency') }),
        ...(sum('locked') > 0 && { locked: sum('locked') }),
      },
    };
  }

  /**
   * The base a tax with these values takes from its record; a tax return takes the one of its original instead.
   * @param values - tax values.
   * @returns the base; null when the values leave it to the tax.
   */
  private recordBase(values: Record<string, unknown>): TaxBase | null {
    return typeof values.refund_of_id === 'number' ? null : recordBaseOf(values);
  }

  /**
   * Whether a sent base is another one than the given base.
   * @param sent - the base a write names; undefined, null, or blank for none.
   * @param base - the base the tax takes.
   */
  private changesBase(sent: unknown, base: TaxBase): boolean {
    if (sent == null || (typeof sent === 'string' && sent.trim() === '')) return false;
    return this.matchKey('base', sent) !== this.matchKey('base', base);
  }

  /**
   * A link to an income, a dividend, an investment, or a crypto investment gives a tax the base of the record, in the
   * same write as the link, so the returns that follow the link take the base with it; unlinking leaves the base.
   * @param link - the table and the id of the record; null for no record.
   */
  protected override linkWrite(link: { table: FeeRecordTable; id: number } | null): Record<string, unknown> {
    const values = super.linkWrite(link);
    const base = recordBaseOf(linkValues(link));
    return base ? { ...values, base } : values;
  }

  /**
   * The service filter as repository options. With `yearBy: 'tax_year'`, a date range of whole years selects taxes by
   * the year they were paid for; any other range, such as a month, still selects by date.
   * @param filter - service filter DTO.
   * @returns the repository filter.
   */
  protected override toRepoFilter(filter: FilterDtoOf<TaxFields>): FilterOptions<TaxDto> {
    const repo = super.toRepoFilter(filter);
    const years = filter.yearBy === 'tax_year' ? wholeYears(filter) : undefined;
    if (!years) return repo;
    const ranges = [
      ...(repo.ranges?.filter((range) => range.column !== 'date') ?? []),
      { column: 'tax_year' as const, ...years },
    ];
    return { ...repo, ranges };
  }
}

/** The answer to a write that gives a tax linked to a record another base than the one of the record. */
const followsRecord = () => ({ ok: false as const, issues: [{ field: 'base', message: errorFollows('record') }] });

/**
 * The years of a date range that starts on January 1 and ends on December 31; either bound may be left out.
 * @param filter - service filter DTO.
 * @returns the first and last year, or undefined when there is no such range.
 */
function wholeYears(filter: { date_from?: string; date_to?: string }): { gte?: number; lte?: number } | undefined {
  const { date_from: from, date_to: to } = filter;
  if (!from && !to) return undefined;
  if ((from && !from.endsWith('-01-01')) || (to && !to.endsWith('-12-31'))) return undefined;
  return { gte: from ? Number(from.slice(0, 4)) : undefined, lte: to ? Number(to.slice(0, 4)) : undefined };
}
