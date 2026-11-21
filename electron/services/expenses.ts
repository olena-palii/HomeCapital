import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { expenses, ReadRepository, Repository, SortSpec } from '@db';
import {
  ConvertedService,
  DateField,
  earliestRecordDate,
  NonNegativeNumberField,
  CurrencyCodeField,
  ForeignIdField,
  BooleanField,
  StringField,
} from './core';
import type { DuplicatePolicy, WriteCounts } from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, FieldsOf } from './core';
import { UNKNOWN_CATEGORY_ID } from './categories';
import type { CategoryService } from './categories';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], categories: CategoryService, now: () => Date) =>
  ({
    date: new DateField('date', now).notBefore(earliestRecordDate).noFuture(),
    original_amount: new NonNegativeNumberField('original_amount'),
    original_currency: new CurrencyCodeField('original_currency', currencyCodes),
    category_id: new ForeignIdField('category_id', categories, 'name').autoCreate().importDefault(UNKNOWN_CATEGORY_ID),
    mandatory: new BooleanField('mandatory').optional(),
    regular: new BooleanField('regular').optional(),
    description: new StringField('description', 500).nullable(),
  }) as const satisfies FieldsOf<ExpenseDto>;

type Fields = ReturnType<typeof fields>;

/** Fields that make two expenses the same purchase when importing. */
const DUPLICATE_KEY = ['date', 'original_amount', 'original_currency', 'category_id', 'description'] as const;

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'category',
  'mandatory',
  'regular',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type ExpenseDto = InferSelectModel<typeof expenses>;
export type ExpenseInsert = InferInsertModel<typeof expenses>;
export type ExpenseField = keyof ExpenseDto;
export type ExpenseListRow = ExpenseDto & ConvertedColumns;

export class ExpenseService extends ConvertedService<ExpenseDto, ExpenseInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: ExpenseField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'original_currency', 'category_id', 'mandatory', 'regular', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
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
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      categories,
      this.now,
    );
  }

  /**
   * Writes imported expenses, skipping copies already stored.
   * @param rows - validated rows in file order.
   * @param onDuplicate - ignored; expenses are never overwritten.
   * @returns the imported count (never updated), the given rows already stored, and the inserted rows.
   */
  protected write(rows: ExpenseInsert[], onDuplicate: DuplicatePolicy): WriteCounts<ExpenseDto, ExpenseInsert> {
    void onDuplicate;
    if (rows.length === 0) return { imported: 0, updated: 0, duplicates: [], rows: [] };
    const fresh = this.freshRows(rows);
    const kept = new Set(fresh);
    const { inserted } = this.repository.insert(fresh);
    return {
      imported: inserted.length,
      updated: 0,
      duplicates: rows.filter((row) => !kept.has(row)),
      rows: inserted,
    };
  }

  /**
   * Drops imported rows already stored.
   * Expenses have no unique key, and the same purchase can happen twice a day,
   * so rows are counted: with M stored and N imported rows of the same `DUPLICATE_KEY` values,
   * `max(0, N - M)` rows are kept.
   * @param rows - non-empty validated rows in file order.
   * @returns rows not yet stored, in file order.
   */
  private freshRows(rows: ExpenseInsert[]): ExpenseInsert[] {
    const dates = rows.map((r) => r.date).sort();
    const stored = this.repository.export({
      selection: { ranges: [{ column: 'date', gte: dates[0], lte: dates[dates.length - 1] }] },
      sort: [],
    });
    const left = new Map<string, number>();
    for (const row of stored) left.set(this.signature(row), (left.get(this.signature(row)) ?? 0) + 1);
    return rows.filter((row) => {
      const key = this.signature(row);
      const count = left.get(key) ?? 0;
      if (count === 0) return true;
      left.set(key, count - 1);
      return false;
    });
  }

  /**
   * Values that make two expenses the same purchase, each compared by its field's `matchKey`.
   * @param row - stored or imported expense.
   * @returns the comparison key.
   */
  private signature(row: Partial<ExpenseInsert>): string {
    return JSON.stringify(DUPLICATE_KEY.map((key) => this.fields[key].matchKey(row[key])));
  }

  /**
   * Takes `mandatory` and `regular` from the expense's category when rows leave them out.
   * Loads categories in one query to avoid an N+1 query loop when importing.
   * @param rows - parsed expense values.
   * @returns rows with both flags set.
   */
  protected override completeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    if (rows.every((row) => row.mandatory !== undefined && row.regular !== undefined)) return rows;
    const categories = new Map(this.categories.choices().map((c) => [c.id, c]));
    return rows.map((row) => {
      if (row.mandatory !== undefined && row.regular !== undefined) return row;
      const category = categories.get(row.category_id as number);
      return {
        ...row,
        mandatory: row.mandatory ?? category?.mandatory,
        regular: row.regular ?? category?.regular,
      };
    });
  }

  /**
   * Takes `mandatory` and `regular` from the expense's category when the row leaves them out.
   * @param row - parsed expense values.
   * @returns the row with both flags set.
   */
  protected completeRow(row: Record<string, unknown>): Record<string, unknown> {
    if (row.mandatory !== undefined && row.regular !== undefined) return row;
    const category = this.categories.get(row.category_id as number);
    return {
      ...row,
      mandatory: row.mandatory ?? category?.mandatory,
      regular: row.regular ?? category?.regular,
    };
  }
}
