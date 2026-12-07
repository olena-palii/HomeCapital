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
import type { CategoryService } from './categories';
import { AccountRecordService, recordAccountField } from './record-accounts';
import type { AccountTypeFilter, AccountInstitutionFilter } from './record-accounts';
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
    // An amount below zero is a refund: money that came back.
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

/**
 * The fields and the `refund`, `linked`, and `amount_range` list filters, which are not fields: they are only typed
 * here, so the filter DTO names them.
 */
type Fields = ReturnType<typeof fields> & {
  account_type: AccountTypeFilter;
  institution_id: AccountInstitutionFilter;
} & { refund: RefundFilter; linked: LinkedFilter; amount_range: AmountRangeFilter; transaction: TransactionLinkFilter };

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'institution',
  'account_type',
  'account',
  'last_four',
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

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type ExpenseDto = InferSelectModel<typeof expenses>;
export type ExpenseInsert = InferInsertModel<typeof expenses>;
export type ExpenseField = keyof ExpenseDto;
export type ExpenseListRow = ExpenseDto & ConvertedColumns;

export class ExpenseService extends AccountRecordService<ExpenseDto, ExpenseInsert, Fields> {
  protected readonly recordsName = 'Expenses';
  protected fields: Fields;
  /** A refund is linked to the expense it gives back, and keeps these values equal to it. */
  protected override refunds = {
    noun: 'expense',
    name: 'refund',
    mirrored: ['category_id', 'mandatory', 'regular', 'subscription'],
  };
  /** Fields that make two expenses the same purchase when importing. */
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
  protected defaultSort: SortSpec<ExpenseDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];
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
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      categories,
      this.now,
    ) as Fields;
  }

  /**
   * Takes `mandatory` and `regular` from the expense's category when rows leave them out.
   * Loads categories in one query to avoid an N+1 query loop when importing.
   * @param rows - parsed expense values.
   * @returns rows with both flags set.
   */
  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (rows.every((row) => row.mandatory !== undefined && row.regular !== undefined && row.subscription !== undefined))
      return rows;
    const categories = new Map(this.categories.choices().map((c) => [c.id, c]));
    return rows.map((row) => {
      if (row.mandatory !== undefined && row.regular !== undefined && row.subscription !== undefined) return row;
      const category = categories.get(row.category_id as number);
      return {
        ...row,
        mandatory: row.mandatory ?? category?.mandatory,
        regular: row.regular ?? category?.regular,
        subscription: row.subscription ?? false,
      };
    });
  }

  /**
   * Takes `mandatory` and `regular` from the expense's category when the row leaves them out.
   * @param row - parsed expense values.
   * @returns the row with flags set.
   */
  protected completeRow(row: Record<string, unknown>): Record<string, unknown> {
    if (row.mandatory !== undefined && row.regular !== undefined && row.subscription !== undefined) return row;
    const category = this.categories.get(row.category_id as number);
    return {
      ...row,
      mandatory: row.mandatory ?? category?.mandatory,
      regular: row.regular ?? category?.regular,
      subscription: row.subscription ?? false,
    };
  }
}
