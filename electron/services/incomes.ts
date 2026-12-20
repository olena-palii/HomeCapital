import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { incomes, ReadRepository, Repository, SortSpec } from '@db';
import {
  BooleanField,
  refundFields,
  transactionIdField,
  descriptionField,
  ForeignIdField,
  UNKNOWN_CATEGORY_ID,
  TRANSACTION_DESCRIPTION,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  AmountRangeFilter,
  FieldsOf,
  LinkedFilter,
  RefundFilter,
  TransactionLinkFilter,
} from './core';
import { withExpectedTaxes } from './income-categories';
import type { ExpectedTaxes, IncomeCategoryService } from './income-categories';
import { AccountRecordService, recordAccountField } from './record-accounts';
import type { AccountInstitutionFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  incomeCategories: IncomeCategoryService,
  now: () => Date,
) =>
  ({
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    category_id: new ForeignIdField('category_id', incomeCategories, 'name')
      .autoCreate()
      .importDefault(UNKNOWN_CATEGORY_ID)
      .withColor('color')
      .withIcon('icon'),
    account_id: recordAccountField(accounts),
    description: descriptionField(),
    passive: new BooleanField('passive').optional(),
  }) as const satisfies FieldsOf<IncomeDto>;

type ListOnlyFilters = {
  institution_id: AccountInstitutionFilter;
  refund: RefundFilter;
  linked: LinkedFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

type Fields = ReturnType<typeof fields> & ListOnlyFilters;

const EXPORT_COLUMNS = [
  'date',
  'institution',
  'account',
  'account_number',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'category',
  'passive',
  'description',
] as const;

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

export type IncomeDto = InferSelectModel<typeof incomes>;
export type IncomeInsert = InferInsertModel<typeof incomes>;
export type IncomeField = keyof IncomeDto;
export type IncomeListRow = IncomeDto & ConvertedColumns;

type IncomeListOptions = Parameters<AccountRecordService<IncomeDto, IncomeInsert, Fields>['list']>[0];
type BaseList = ReturnType<AccountRecordService<IncomeDto, IncomeInsert, Fields>['list']>;
export type IncomeTaxes = ExpectedTaxes;
type IncomeListWithExpectedTaxes = Omit<BaseList, 'items'> & { items: (BaseList['items'][number] & IncomeTaxes)[] };

export class IncomeService extends AccountRecordService<IncomeDto, IncomeInsert, Fields> {
  protected readonly recordsName = 'Incomes';
  protected fields: Fields;
  protected override refunds = { noun: 'income', name: 'reversal', mirrored: ['category_id', 'passive'] };
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'category_id', 'description'] as const;
  protected searchColumns: IncomeField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'account_id', 'original_currency', 'category_id', 'passive', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<IncomeDto>[];

  constructor(
    repository: Repository<IncomeDto, IncomeInsert>,
    readRepository: ReadRepository<IncomeListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly incomeCategories: IncomeCategoryService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      incomeCategories,
      this.now,
    ) as Fields;
  }

  override list(options: IncomeListOptions = {}): IncomeListWithExpectedTaxes {
    const result = super.list(options);
    return { ...result, items: withExpectedTaxes(result.items, this.incomeCategories.taxRates()) };
  }

  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (rows.every((row) => row.passive !== undefined)) return rows;
    const passiveByCategory = new Map(this.incomeCategories.choices().map((c) => [c.id, c.passive]));
    return rows.map((row) =>
      row.passive !== undefined ? row : { ...row, passive: passiveByCategory.get(row.category_id as number) ?? false },
    );
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    if (row.passive !== undefined) return row;
    return { ...row, passive: this.incomeCategories.get(row.category_id as number)?.passive ?? false };
  }
}
