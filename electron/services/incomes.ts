import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { incomes, ReadRepository, Repository, SortSpec } from '@db';
import { ConvertedService, refundFields, descriptionField, ForeignIdField, UNKNOWN_CATEGORY_ID } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf, LinkedFilter, RefundFilter } from './core';
import { withExpectedTaxes } from './income-categories';
import type { ExpectedTaxes, IncomeCategoryService } from './income-categories';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], incomeCategories: IncomeCategoryService, now: () => Date) =>
  ({
    // An amount below zero is a refund: money that came back.
    ...refundFields(currencyCodes, now),
    category_id: new ForeignIdField('category_id', incomeCategories, 'name')
      .autoCreate()
      .importDefault(UNKNOWN_CATEGORY_ID)
      .withColor('color'),
    description: descriptionField(),
  }) as const satisfies FieldsOf<IncomeDto>;

/**
 * The fields and the `refund` and `linked` list filters, which are not fields: they are only typed here, so the
 * filter DTO names them.
 */
type Fields = ReturnType<typeof fields> & { refund: RefundFilter; linked: LinkedFilter };

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'category',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type IncomeDto = InferSelectModel<typeof incomes>;
export type IncomeInsert = InferInsertModel<typeof incomes>;
export type IncomeField = keyof IncomeDto;
export type IncomeListRow = IncomeDto & ConvertedColumns;

type IncomeListOptions = Parameters<ConvertedService<IncomeDto, IncomeInsert, Fields>['list']>[0];
type BaseList = ReturnType<ConvertedService<IncomeDto, IncomeInsert, Fields>['list']>;
/** What a listed income says about the taxes expected from it. */
export type IncomeTaxes = ExpectedTaxes;
/** The answer of `list`: every row has its expected taxes. */
type IncomeListResult = Omit<BaseList, 'items'> & { items: (BaseList['items'][number] & IncomeTaxes)[] };

export class IncomeService extends ConvertedService<IncomeDto, IncomeInsert, Fields> {
  protected fields: Fields;
  /** A reversal is linked to the income it gives back, and keeps these values equal to it. */
  protected override refunds = { noun: 'income', name: 'reversal', mirrored: ['category_id'] };
  /** Fields that make two incomes the same receipt when importing. */
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'category_id', 'description'] as const;
  protected searchColumns: IncomeField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'original_currency', 'category_id', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<IncomeDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<IncomeDto, IncomeInsert>,
    readRepository: ReadRepository<IncomeListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly incomeCategories: IncomeCategoryService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      incomeCategories,
      this.now,
    ) as Fields;
  }

  /**
   * Lists incomes; every row also has the tax rate of its category in the year of its date, or else in the last
   * year before it that has one, and the taxes expected from it.
   */
  override list(options: IncomeListOptions = {}): IncomeListResult {
    const result = super.list(options);
    return { ...result, items: withExpectedTaxes(result.items, this.incomeCategories.taxRates()) };
  }
}
