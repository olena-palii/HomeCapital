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
import type { AccountTypeFilter, AccountInstitutionFilter } from './record-accounts';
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
    // An amount below zero is a refund: money that came back.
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
  'passive',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type IncomeDto = InferSelectModel<typeof incomes>;
export type IncomeInsert = InferInsertModel<typeof incomes>;
export type IncomeField = keyof IncomeDto;
export type IncomeListRow = IncomeDto & ConvertedColumns;

type IncomeListOptions = Parameters<AccountRecordService<IncomeDto, IncomeInsert, Fields>['list']>[0];
type BaseList = ReturnType<AccountRecordService<IncomeDto, IncomeInsert, Fields>['list']>;
/** What a listed income says about the taxes expected from it. */
export type IncomeTaxes = ExpectedTaxes;
/** The answer of `list`: every row has its expected taxes. */
type IncomeListResult = Omit<BaseList, 'items'> & { items: (BaseList['items'][number] & IncomeTaxes)[] };

export class IncomeService extends AccountRecordService<IncomeDto, IncomeInsert, Fields> {
  protected readonly recordsName = 'Incomes';
  protected fields: Fields;
  /** A reversal is linked to the income it gives back, and keeps these values equal to it. */
  protected override refunds = { noun: 'income', name: 'reversal', mirrored: ['category_id', 'passive'] };
  /** Fields that make two incomes the same receipt when importing. */
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'category_id', 'description'] as const;
  protected searchColumns: IncomeField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'account_id', 'original_currency', 'category_id', 'passive', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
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
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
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

  /**
   * Takes `passive` from the income's category when rows leave it out.
   * Loads categories in one query to avoid an N+1 query loop when importing.
   * @param rows - parsed income values.
   * @returns rows with `passive` set.
   */
  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (rows.every((row) => row.passive !== undefined)) return rows;
    const passive = new Map(this.incomeCategories.choices().map((c) => [c.id, c.passive]));
    return rows.map((row) =>
      row.passive !== undefined ? row : { ...row, passive: passive.get(row.category_id as number) ?? false },
    );
  }

  /**
   * Takes `passive` from the income's category when the row leaves it out.
   * @param row - parsed income values.
   * @returns the row with `passive` set.
   */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    if (row.passive !== undefined) return row;
    return { ...row, passive: this.incomeCategories.get(row.category_id as number)?.passive ?? false };
  }
}
