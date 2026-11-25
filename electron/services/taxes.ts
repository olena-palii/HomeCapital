import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import { taxTypes } from '@db';
import type { FilterOptions, ReadRepository, Repository, SortSpec, taxes } from '@db';
import { CatalogCodeField, ConvertedService, convertibleFields, descriptionField, EnumField, Field } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf, FilterDtoOf } from './core';
import type { CatalogService } from './catalogs';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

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

const fields = (currencyCodes: readonly string[], countries: CatalogService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    // No country is `null`; a blank country is none.
    country: new CatalogCodeField('country', countries.codes()).nullable(),
    // A tax without a type is `unknown`.
    type: new EnumField('type', taxTypes).default('unknown'),
    // No year is `null`: the year of the date.
    year: new YearField('year', now).nullable(),
    description: descriptionField(),
  }) as const satisfies FieldsOf<Omit<TaxDto, 'tax_year'>>;

type Fields = ReturnType<typeof fields>;
/**
 * The fields and the `yearBy` list filter. `yearBy` is not a field of a tax, so `fields` does not hold it: it is
 * only typed here, so the filter DTO of the list, export, and batch calls names it.
 */
type TaxFields = Fields & { yearBy: YearByFilter };

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'country',
  'type',
  'year',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type TaxDto = InferSelectModel<typeof taxes>;
export type TaxInsert = InferInsertModel<typeof taxes>;
export type TaxField = keyof TaxDto;
export type TaxListRow = TaxDto & ConvertedColumns;

export class TaxService extends ConvertedService<TaxDto, TaxInsert, TaxFields> {
  // `yearBy` is only a filter, so the object does not hold it.
  protected fields: TaxFields;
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
    return ['date', 'year', 'original_currency', 'country', 'type', 'description'];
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
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      countries,
      this.now,
    ) as TaxFields;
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
