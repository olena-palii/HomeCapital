import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { taxTypes } from '@db';
import type { ReadRepository, Repository, SortSpec, taxes } from '@db';
import { CatalogCodeField, ConvertedService, convertibleFields, descriptionField, EnumField } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf } from './core';
import type { CatalogService } from './catalogs';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], countries: CatalogService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    // No country is `null`; a blank country is none.
    country: new CatalogCodeField('country', countries.codes()).nullable(),
    // A tax without a type is `other`.
    type: new EnumField('type', taxTypes).default('other'),
    description: descriptionField(),
  }) as const satisfies FieldsOf<TaxDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'country',
  'type',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type TaxDto = InferSelectModel<typeof taxes>;
export type TaxInsert = InferInsertModel<typeof taxes>;
export type TaxField = keyof TaxDto;
export type TaxListRow = TaxDto & ConvertedColumns;

export class TaxService extends ConvertedService<TaxDto, TaxInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two taxes the same payment when importing. */
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'country', 'type', 'description'] as const;
  protected optionColumns = ['country'] as const;
  protected searchColumns: TaxField[] = ['date', 'original_amount', 'country', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'original_currency', 'country', 'type', 'description'];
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
    );
  }
}
