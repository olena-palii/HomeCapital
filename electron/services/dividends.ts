import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { dividends, ReadRepository, Repository, SortSpec } from '@db';
import { CatalogCodeField, ConvertedService, convertibleFields, descriptionField, TickerField } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf } from './core';
import type { CatalogService } from './catalogs';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], brokerCodes: string[], now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    broker: new CatalogCodeField('broker', brokerCodes),
    stock: new TickerField('stock'),
    description: descriptionField(),
  }) as const satisfies FieldsOf<DividendDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'broker',
  'stock',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type DividendDto = InferSelectModel<typeof dividends>;
export type DividendInsert = InferInsertModel<typeof dividends>;
export type DividendField = keyof DividendDto;
export type DividendListRow = DividendDto & ConvertedColumns;

export class DividendService extends ConvertedService<DividendDto, DividendInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two dividends the same payment when importing. */
  protected duplicateKey = ['date', 'broker', 'stock', 'original_amount', 'original_currency', 'description'] as const;
  protected optionColumns = ['stock', 'broker'] as const;
  protected searchColumns: DividendField[] = ['date', 'original_amount', 'stock', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'broker', 'stock', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<DividendDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<DividendDto, DividendInsert>,
    readRepository: ReadRepository<DividendListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    brokers: CatalogService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      brokers.codes(),
      this.now,
    );
  }
}
