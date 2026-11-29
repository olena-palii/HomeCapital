import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import { taxTypes } from '@db';
import type { FilterOptions, ReadRepository, Repository, SortSpec, taxes } from '@db';
import { BooleanField, CatalogCodeField, refundFields, descriptionField, EnumField, Field } from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  FieldsOf,
  FilterDtoOf,
  Issue,
  RefundFilter,
} from './core';
import type { CatalogService } from './catalogs';
import { AccountRecordService, externalAccountField } from './record-accounts';
import type { AccountTypeFilter, AccountInstitutionFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { FEE_COLUMNS, FEE_RECORD_COLUMNS, FeeLinks, feeRecordFields, linkOf, linkValues } from './fee-links';
import type { FeeLink, FeeRecord, FeeRecordsSource, FeeRecordTable, LinkedFilter } from './fee-links';
import type { RateService } from './rates';

/** Why a tax that is not a withholding tax takes no record. */
export const ERROR_NOT_WITHHELD = 'Only a withholding tax is linked to a record';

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
    // No country is `null`; a blank country is none.
    country: new CatalogCodeField('country', countries.codes()).nullable(),
    // A tax without a type is `unknown`.
    type: new EnumField('type', taxTypes).default('unknown'),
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
 * The fields and the `yearBy`, `linked`, and `refund` list filters. They are not fields of a tax, so `fields` does
 * not hold them: they are only typed here, so the filter DTO of the list, export, and batch calls names them.
 */
type TaxFields = Fields & { yearBy: YearByFilter; linked: LinkedFilter; refund: RefundFilter };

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

type TaxListOptions = Parameters<AccountRecordService<TaxDto, TaxInsert, TaxFields>['list']>[0];
type BaseList = ReturnType<AccountRecordService<TaxDto, TaxInsert, TaxFields>['list']>;
/** The answer of `list`: every row has the record it is charged on. */
type TaxListResult = Omit<BaseList, 'items'> & { items: (BaseList['items'][number] & { record: FeeRecord | null })[] };

export class TaxService extends AccountRecordService<TaxDto, TaxInsert, TaxFields> {
  protected readonly recordsName = 'Taxes';
  // `yearBy`, `linked`, and `refund` are only filters, so the object does not hold them.
  protected fields: TaxFields;
  /** A return is linked to the tax it gives back, and keeps these values equal to it. */
  protected override refunds = {
    noun: 'tax',
    name: 'return',
    mirrored: ['type', 'country', 'year', 'withheld', ...FEE_COLUMNS],
  };
  // A fee that is not a refund has a link of its own: the record it was charged on.
  protected override linkedByOriginal = false;
  private readonly links = new FeeLinks('tax');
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
      'withheld',
      'description',
    ];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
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

  /** Registers what knows the records a tax is charged on. */
  setRecordsSource(source: FeeRecordsSource): void {
    this.links.setSource(source);
  }

  /**
   * Points taxes at one record, or at none, and changes nothing else of them.
   * @param ids - ids of the taxes.
   * @param link - the table and the id of the record; null for no record.
   * @returns how many taxes were written.
   */
  setRecord(ids: number[], link: { table: FeeRecordTable; id: number } | null): number {
    if (ids.length === 0) return 0;
    const { updated } = this.repository.update(ids, linkValues(link));
    // The returns of these taxes are withheld from the record of their original.
    this.followRefunds(updated);
    return updated.length;
  }

  /** Lists taxes; every row also has the record it is charged on. */
  override list(options: TaxListOptions = {}): TaxListResult {
    const result = super.list(options);
    return { ...result, items: this.links.withRecords(result.items) };
  }

  /**
   * A tax that stops being a withholding tax loses its record, and an External tax never stops being one. A patch
   * that also names a record says two things at once, and is left to be rejected.
   * @param id - tax id.
   * @param patch - partial tax values.
   * @returns the updated tax, or the issues.
   */
  override update(id: number, patch: Parameters<AccountRecordService<TaxDto, TaxInsert, TaxFields>['update']>[1]) {
    // An External tax is always a withholding tax, whatever the patch says.
    if (patch.external ?? this.get(id)?.external) return super.update(id, { ...patch, withheld: true });
    const unlinks = patch.withheld === false && linkOf(patch as Partial<FeeLink>) === null;
    return super.update(id, unlinks ? { ...patch, ...linkValues(null) } : patch);
  }

  /** An External return is a withholding tax of its own: it does not take that from the tax it gives back. */
  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    return refund.external === true ? mirrored.filter((key) => key !== 'withheld') : mirrored;
  }

  /**
   * An External tax is always a withholding tax.
   * @param row - parsed tax values.
   * @returns the row, with `withheld` true for an External tax.
   */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.external === true ? { ...row, withheld: true } : row;
  }

  /**
   * Makes the External taxes a bulk update left otherwise withholding taxes again, and unlinks the taxes it left
   * with a record and without being withholding taxes.
   * @param rows - the written rows.
   */
  protected override afterWrite(rows: TaxDto[]): void {
    // A bulk update does not make an External tax anything but a withholding tax.
    const external = rows.filter((row) => row.external && !row.withheld).map((row) => row.id);
    if (external.length > 0) this.repository.update(external, { withheld: true });
    this.setRecord(
      rows.filter((row) => !row.withheld && !row.external && linkOf(row) !== null).map((row) => row.id),
      null,
    );
    super.afterWrite(rows);
  }

  /** The record of a tax is one stored record, and only a withholding tax has one. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const link = linkOf(row);
    const withheld =
      link && row.withheld !== true ? [{ field: FEE_RECORD_COLUMNS[link.table], message: ERROR_NOT_WITHHELD }] : [];
    return [...super.rowIssues(row), ...this.links.issues(row), ...withheld];
  }

  /**
   * The service filter as repository options. With `yearBy: 'tax_year'`, a date range of whole years selects taxes by
   * the year they were paid for; any other range, such as a month, still selects by date.
   * @param filter - service filter DTO.
   * @returns the repository filter.
   */
  protected override toRepoFilter(filter: FilterDtoOf<TaxFields>): FilterOptions<TaxDto> {
    const base = super.toRepoFilter({ ...filter, linked: undefined });
    // Only a withholding tax takes a record.
    const { anyOf } = this.links.conditions(filter.linked, { withheld: true }) as Pick<FilterOptions<TaxDto>, 'anyOf'>;
    const repo = { ...base, anyOf: anyOf ? [...(base.anyOf ?? []), ...anyOf] : base.anyOf };
    const years = filter.yearBy === 'tax_year' ? wholeYears(filter) : undefined;
    if (!years) return repo;
    const ranges = [
      ...(repo.ranges?.filter((range) => range.column !== 'date') ?? []),
      { column: 'tax_year' as const, ...years },
    ];
    return { ...repo, ranges };
  }
}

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
