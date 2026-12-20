import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { expenses, ReadRepository, Repository, SortSpec } from '@db';
import {
  refundFields,
  transactionIdField,
  descriptionField,
  ForeignIdField,
  BooleanField,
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
import type { CategoryDto, CategoryService } from './categories';
import { AccountRecordService, recordAccountField } from './record-accounts';
import type { AccountInstitutionFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  categories: CategoryService,
  now: () => Date,
) =>
  ({
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    category_id: new ForeignIdField('category_id', categories, 'name')
      .autoCreate()
      .importDefault(UNKNOWN_CATEGORY_ID)
      .withColor('color')
      .withIcon('icon'),
    mandatory: new BooleanField('mandatory').optional(),
    regular: new BooleanField('regular').optional(),
    subscription: new BooleanField('subscription').optional(),
    account_id: recordAccountField(accounts),
    description: descriptionField(),
  }) as const satisfies FieldsOf<ExpenseDto>;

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
  'mandatory',
  'regular',
  'subscription',
  'description',
] as const;

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

export type ExpenseDto = InferSelectModel<typeof expenses>;
export type ExpenseInsert = InferInsertModel<typeof expenses>;
export type ExpenseField = keyof ExpenseDto;
export type ExpenseListRow = ExpenseDto & ConvertedColumns;

export class ExpenseService extends AccountRecordService<ExpenseDto, ExpenseInsert, Fields> {
  protected readonly recordsName = 'Expenses';
  protected fields: Fields;
  protected override refunds = {
    noun: 'expense',
    name: 'refund',
    mirrored: ['category_id', 'mandatory', 'regular', 'subscription'],
  };
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'category_id', 'description'] as const;
  protected searchColumns: ExpenseField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return [
      'date',
      'account_id',
      'original_currency',
      'category_id',
      'mandatory',
      'regular',
      'subscription',
      'description',
    ];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<ExpenseDto>[];
  constructor(
    repository: Repository<ExpenseDto, ExpenseInsert>,
    readRepository: ReadRepository<ExpenseListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    protected readonly categories: CategoryService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      categories,
      this.now,
    ) as Fields;
  }

  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (rows.every(hasEveryFlag)) return rows;
    const categoryById = new Map(this.categories.choices().map((c) => [c.id, c]));
    return rows.map((row) =>
      hasEveryFlag(row) ? row : withCategoryFlags(row, categoryById.get(row.category_id as number)),
    );
  }

  protected completeRow(row: Record<string, unknown>): Record<string, unknown> {
    if (hasEveryFlag(row)) return row;
    return withCategoryFlags(row, this.categories.get(row.category_id as number));
  }
}

const hasEveryFlag = (row: Record<string, unknown>): boolean =>
  row.mandatory !== undefined && row.regular !== undefined && row.subscription !== undefined;

const withCategoryFlags = (
  row: Record<string, unknown>,
  category: Pick<CategoryDto, 'mandatory' | 'regular'> | null | undefined,
): Record<string, unknown> => ({
  ...row,
  mandatory: row.mandatory ?? category?.mandatory,
  regular: row.regular ?? category?.regular,
  subscription: row.subscription ?? false,
});
