import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { CategoryTarget, expenses, ReadRepository, Repository, SortSpec } from '@db';
import {
  ConvertedService,
  convertibleFields,
  DEFAULT_FORMATS,
  descriptionField,
  ForeignIdField,
  BooleanField,
  inTransaction,
  UNKNOWN_CATEGORY_ID,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  ImportOptions,
  ImportResult,
  Result,
  TableSelection,
  Transact,
  UpdateResult,
  WriteCounts,
} from './core';
import type { CategoryService } from './categories';
import type { CommissionService } from './commissions';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import type { TaxService } from './taxes';

const fields = (currencyCodes: readonly string[], categories: CategoryService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    category_id: new ForeignIdField('category_id', categories, 'name')
      .autoCreate()
      .importDefault(UNKNOWN_CATEGORY_ID)
      .withColor('color'),
    mandatory: new BooleanField('mandatory').optional(),
    regular: new BooleanField('regular').optional(),
    subscription: new BooleanField('subscription').optional(),
    description: descriptionField(),
  }) as const satisfies FieldsOf<ExpenseDto>;

type Fields = ReturnType<typeof fields>;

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
  'subscription',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Column of the rows an import moves to another table that says which of the moved rows each one is. */
const MOVED_ROW = '#row';

export type ExpenseDto = InferSelectModel<typeof expenses>;
export type ExpenseInsert = InferInsertModel<typeof expenses>;
export type ExpenseField = keyof ExpenseDto;
export type ExpenseListRow = ExpenseDto & ConvertedColumns;

/** A table an expense is written to instead when its category has that target. */
export type MovedTable = Exclude<CategoryTarget, 'expenses'>;
/** What `create` and `update` return for an expense written to another table: that table and the new row's id. */
export type ExpenseMoved = { moved: { table: MovedTable; id: number } };
/** How many expenses were written to each other table. */
export type MovedCounts = Record<MovedTable, number>;

/** The tables expenses move to, by target. */
export type MoveTargets = { taxes: TaxService; commissions: CommissionService };

const NONE_MOVED: MovedCounts = { taxes: 0, commissions: 0 };

/** The values an expense keeps when it moves to another table. */
type MovedValues = { date: string; original_amount: number; original_currency: string; description?: string };

/**
 * The values of an expense that another table keeps.
 * @param row - expense values.
 * @returns date, original amount and currency, and the description when there is one.
 */
function movedValues(row: Record<string, unknown>): MovedValues {
  const description = typeof row.description === 'string' && row.description !== '' ? row.description : undefined;
  return {
    date: row.date as string,
    original_amount: row.original_amount as number,
    original_currency: row.original_currency as string,
    description,
  };
}

/**
 * The keys of a patch it sets.
 * @param patch - partial values.
 * @returns the patch without its `undefined` keys.
 */
function definedOf(patch: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
}

export class ExpenseService extends ConvertedService<ExpenseDto, ExpenseInsert, Fields, ExpenseMoved> {
  protected fields: Fields;
  /** Fields that make two expenses the same purchase when importing. */
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'category_id', 'description'] as const;
  protected searchColumns: ExpenseField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'original_currency', 'category_id', 'mandatory', 'regular', 'subscription', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<ExpenseDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];
  /** Rows the running import wrote to other tables. */
  private importMoved: MovedCounts = { ...NONE_MOVED };

  constructor(
    repository: Repository<ExpenseDto, ExpenseInsert>,
    readRepository: ReadRepository<ExpenseListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    protected readonly categories: CategoryService,
    private readonly targets: MoveTargets,
    private readonly transact: Transact,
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
   * Stores an expense; in a category of another target, stores it in that table instead.
   * @param input - expense values.
   * @returns the expense, or the table and id it was stored in, or the issues.
   */
  override create(input: CreateInputOf<Fields>): Result<ExpenseDto | ExpenseMoved> {
    const table = this.movedTable(input.category_id);
    if (!table) return super.create(input);
    return inTransaction(this.transact, () => this.moveTo(table, movedValues(input)));
  }

  /**
   * Updates an expense; when its category gets another target, moves it to that table and deletes the expense.
   * @param id - expense id.
   * @param patch - partial expense values.
   * @returns the expense, or the table and id it was moved to, or the issues.
   */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<ExpenseDto | ExpenseMoved> {
    const stored = this.get(id);
    const table = stored && this.movedTable(patch.category_id === undefined ? stored.category_id : patch.category_id);
    if (!stored || !table) return super.update(id, patch);
    return inTransaction(this.transact, () => {
      const moved = this.moveTo(table, movedValues({ ...stored, ...definedOf(patch) }));
      if (moved.ok) super.delete(id);
      return moved;
    });
  }

  /**
   * Updates the selected expenses; a category of another target moves every one of them to that table and deletes
   * the expenses, all or none.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial expense values.
   * @returns the number of expenses updated and moved, or the issues.
   */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, ExpenseDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult & { moved: MovedCounts }> {
    const table = this.movedTable(patch.category_id);
    if (!table) {
      const result = super.batchUpdate(selection, patch);
      return result.ok ? { ok: true, data: { ...result.data, moved: { ...NONE_MOVED } } } : result;
    }
    // A move changes only what a batch update may change.
    const batchIssues = this.batchIssues(patch);
    if (batchIssues.length > 0) return { ok: false, issues: batchIssues };
    // Checked here as in any batch update, so a wrong value is rejected even when nothing is selected.
    const parsed = this.parsePatch(patch);
    if (!parsed.ok) return parsed;
    return inTransaction(this.transact, () => {
      const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      for (const row of rows) {
        const moved = this.moveTo(table, movedValues({ ...row, ...definedOf(patch) }));
        if (!moved.ok) return moved;
      }
      super.batchDelete(rows.map((row) => row.id));
      return { ok: true, data: { updated: 0, moved: { ...NONE_MOVED, [table]: rows.length } } };
    });
  }

  /**
   * Imports expenses; rows of a category of another target are imported into that table, all in one transaction.
   * @param data - rows where the first row is the header and the rest are data rows.
   * @param options - column mapping and formats.
   * @returns the counts, with `imported` counting the moved rows too and `moved` counting them by table.
   */
  override import(data: string[][], options: ImportOptions<Fields> = {}): ImportResult & { moved: MovedCounts } {
    return this.transact(() => {
      this.importMoved = { ...NONE_MOVED };
      const result = super.import(data, options);
      return { ...result, moved: this.importMoved };
    });
  }

  /**
   * Writes imported expenses; rows of a category of another target go to that table's import, which counts their
   * duplicates against the rows stored there.
   * @param rows - validated rows in file order.
   * @param onDuplicate - what to do with keys that already exist.
   * @returns the counts of every table, the given rows not written as duplicates, and the expenses inserted.
   */
  protected override write(
    rows: ExpenseInsert[],
    onDuplicate: DuplicatePolicy,
  ): WriteCounts<ExpenseDto, ExpenseInsert> {
    const targets = new Map(this.categories.choices().map((c) => [c.id, c.target]));
    const kept: ExpenseInsert[] = [];
    const moving: Record<MovedTable, ExpenseInsert[]> = { taxes: [], commissions: [] };
    for (const row of rows) {
      const target = targets.get(row.category_id) ?? 'expenses';
      if (target === 'expenses') kept.push(row);
      else moving[target].push(row);
    }
    const own = super.write(kept, onDuplicate);
    let imported = own.imported;
    const duplicates = [...own.duplicates];
    for (const table of ['taxes', 'commissions'] as const) {
      if (moving[table].length === 0) continue;
      const result = this.importInto(table, moving[table]);
      imported += result.imported;
      this.importMoved[table] = result.imported;
      duplicates.push(...result.duplicates);
    }
    return { ...own, imported, duplicates };
  }

  /**
   * Imports expenses into another table through its service.
   * @param table - the table.
   * @param rows - validated expenses of categories with that target.
   * @returns the number imported, and the given rows that table counted as duplicates.
   * @throws Error when that table rejects a row the expenses accepted, so the whole import is undone.
   */
  private importInto(table: MovedTable, rows: ExpenseInsert[]): { imported: number; duplicates: ExpenseInsert[] } {
    const header = [MOVED_ROW, 'date', 'original_amount', 'original_currency', 'type', 'description'];
    const cells = rows.map((row, i) => [
      String(i),
      row.date,
      String(row.original_amount),
      row.original_currency,
      'unknown',
      row.description ?? '',
    ]);
    const result = this.targets[table].import([header, ...cells], DEFAULT_FORMATS);
    if (result.failed > 0)
      throw new Error(`Import into ${table} failed: ${result.failedRows[1][result.failedRows[1].length - 1]}`);
    const duplicates = result.duplicateRows.slice(1).map((cells) => rows[Number(cells[0])]);
    return { imported: result.imported, duplicates };
  }

  /**
   * The table an expense of a category is written to instead of expenses.
   * @param categoryId - category id, as sent.
   * @returns the table, or null when the category keeps its expenses or does not exist.
   */
  private movedTable(categoryId: unknown): MovedTable | null {
    if (typeof categoryId !== 'number') return null;
    const target = this.categories.get(categoryId)?.target;
    return target === 'taxes' || target === 'commissions' ? target : null;
  }

  /**
   * Stores the values of an expense in another table, as a record of type `unknown`.
   * @param table - the table.
   * @param values - the values the expense keeps.
   * @returns the table and the new row's id, or that table's issues.
   */
  private moveTo(table: MovedTable, values: MovedValues): Result<ExpenseMoved> {
    const result =
      table === 'taxes'
        ? this.targets.taxes.create({ ...values, type: 'unknown' })
        : this.targets.commissions.create({ ...values, type: 'unknown', investment: false });
    return result.ok ? { ok: true, data: { moved: { table, id: result.data.id } } } : result;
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

  /**
   * Whether any expense is in the category.
   * @param categoryId - category id.
   */
  hasCategory(categoryId: number): boolean {
    return this.repository.find({ category_id: categoryId }).length > 0;
  }
}
