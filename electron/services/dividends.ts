import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { dividends, ReadRepository, Repository, SortSpec } from '@db';
import {
  ConvertedService,
  convertibleFields,
  descriptionField,
  ForeignIdField,
  TickerField,
  UNKNOWN_CATEGORY_ID,
  zodIssues,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  FieldsOf,
  FilterDtoOf,
  Issue,
  Result,
  TableSelection,
  UpdateResult,
} from './core';
import { errorInstitutionKind, INSTITUTION_LABEL, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import { withExpectedTaxes } from './income-categories';
import type { ExpectedTaxes, IncomeCategoryService } from './income-categories';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';

const fields = (
  currencyCodes: readonly string[],
  institutions: InstitutionService,
  incomeCategories: IncomeCategoryService,
  stocks: StockService,
  now: () => Date,
) =>
  ({
    ...convertibleFields(currencyCodes, now),
    broker_id: institutionIdField('broker_id', institutions),
    // A dividend is written with the ticker of its stock; a ticker no stock has adds the stock.
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    // A dividend without an income category is of the built-in Unknown; import adds a category it does not know.
    category_id: new ForeignIdField('category_id', incomeCategories, 'name')
      .autoCreate()
      .importDefault(UNKNOWN_CATEGORY_ID)
      .default(UNKNOWN_CATEGORY_ID)
      .withColor('color'),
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
  'category',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type DividendDto = InferSelectModel<typeof dividends>;
export type DividendInsert = InferInsertModel<typeof dividends>;
/** A column of a dividend; `stock` is the ticker of its stock. */
export type DividendField = keyof DividendDto | 'stock';
export type DividendListRow = DividendDto & ConvertedColumns;
/** A dividend with the ticker of its stock. */
export type DividendWithStock = DividendDto & { stock: string };

/** What a dividend is written with: the stock is its id, or its ticker as typed, which adds the stock when new. */
type WithTicker<T> = T & { stock?: unknown };

/** The filter of the list: the fields' filters, and the tickers of the stocks to keep. */
type DividendFilter = FilterDtoOf<Fields> & { stock?: string[] };

/** The ticker of a stock as typed in a dividend. */
const stockTicker = new TickerField('stock');

type BaseListOptions = NonNullable<Parameters<ConvertedService<DividendDto, DividendInsert, Fields>['list']>[0]>;
/** What `list` takes: also the tickers of the stocks to keep, and `stock` as a sort column. */
type DividendListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  sortBy?: BaseListOptions['sortBy'] | 'stock';
};
type BaseList = ReturnType<ConvertedService<DividendDto, DividendInsert, Fields>['list']>;
/** The answer of `list`: every row has its expected taxes. */
type DividendListResult = Omit<BaseList, 'items'> & { items: (BaseList['items'][number] & ExpectedTaxes)[] };

export class DividendService extends ConvertedService<DividendDto, DividendInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two dividends the same payment when importing. */
  protected duplicateKey = [
    'date',
    'broker_id',
    'stock_id',
    'original_amount',
    'original_currency',
    'description',
  ] as const;
  protected searchColumns: (keyof DividendDto)[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'broker_id', 'stock_id', 'original_currency', 'category_id', 'description'];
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
    private readonly institutions: InstitutionService,
    private readonly incomeCategories: IncomeCategoryService,
    private readonly stocks: StockService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      institutions,
      incomeCategories,
      stocks,
      this.now,
    );
  }

  /** A dividend with the ticker of its stock. */
  override get(id: number): DividendWithStock | null {
    const dividend = super.get(id);
    return dividend && this.withTicker(dividend);
  }

  /** The stock is named by its ticker; a ticker no stock has adds the stock. */
  override create(input: WithTicker<Partial<CreateInputOf<Fields>>>): Result<DividendWithStock> {
    // A dividend without a stock is answered as one with an empty ticker: "Stock is required".
    const named = input.stock === undefined && input.stock_id === undefined ? { ...input, stock: '' } : input;
    return this.withStock(named, (resolved) => this.tickerOf(super.create(resolved as CreateInputOf<Fields>)));
  }

  /** The stock is named by its ticker; a ticker no stock has adds the stock. */
  override update(id: number, patch: WithTicker<Partial<CreateInputOf<Fields>>>): Result<DividendWithStock> {
    return this.withStock(patch, (resolved) => this.tickerOf(super.update(id, resolved)));
  }

  /**
   * Exports the selected dividends; the selection may name the tickers of the stocks to keep and sort by `stock`, and
   * the columns may name `stock`, the ticker.
   */
  override export(
    selection: number[] | (DividendListOptions & { excludeIds?: number[] }),
    columns: (DividendField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    type Base = ConvertedService<DividendDto, DividendInsert, Fields>['export'];
    return super.export(selection as Parameters<Base>[0], columns as Parameters<Base>[1]);
  }

  /** What the selected dividends share; the stock they share also by its ticker, under `stock`. */
  override batchValues(selection: TableSelection<FilterDtoOf<Fields>, DividendDto>): Result<Record<string, unknown>> {
    const result = super.batchValues(selection);
    if (!result.ok) return result;
    const id = result.data.stock_id;
    return {
      ok: true,
      data: { ...result.data, stock: typeof id === 'number' ? (this.stocks.get(id)?.ticker ?? null) : null },
    };
  }

  /**
   * Lists dividends; every row also has the tax rate of its income category for the year of its date, and the taxes
   * expected from it, as an income has.
   */
  override list(options: DividendListOptions = {}): DividendListResult {
    const result = super.list(options as BaseListOptions);
    return { ...result, items: withExpectedTaxes(result.items, this.incomeCategories.taxRates()) };
  }

  /** A dividend is paid through a broker. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.brokerIssues(row.broker_id), ...this.tickerIssues(row.stock_id)];
  }

  /** A dividend is paid through a broker. */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, DividendDto>,
    patch: WithTicker<Partial<CreateInputOf<Fields>>>,
  ): Result<UpdateResult> {
    const issues = this.brokerIssues(patch.broker_id);
    if (issues.length > 0) return { ok: false, issues };
    return this.withStock(patch, (resolved) => super.batchUpdate(selection, resolved));
  }

  /**
   * Runs a write with the stock a typed ticker names: found, or added when new; an added stock is removed again when
   * the write fails.
   * @param input - the values to write; `stock` is a ticker, as typed.
   * @param write - the write, given the values with `stock_id` in place of `stock`.
   * @returns the result of the write, or the issues of the ticker.
   */
  private withStock<T, R>(input: T & { stock?: unknown }, write: (resolved: T) => Result<R>): Result<R> {
    const { stock, ...rest } = input;
    if (stock === undefined) return write(rest as T);
    const parsed = stockTicker.schema.safeParse(stock);
    if (!parsed.success)
      return { ok: false, issues: zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'stock' })) };
    const ticker = parsed.data as string;
    const stored = this.stocks.findByTicker(ticker);
    const added = stored ? undefined : this.stocks.createImported({ ticker });
    if (added && !added.ok)
      return { ok: false, issues: added.issues.map(({ message }) => ({ field: 'stock', message })) };
    const id = stored?.id ?? (added as { data: { id: number } }).data.id;
    const result = write({ ...rest, stock_id: id } as T);
    if (!result.ok && added) this.stocks.delete(id);
    return result;
  }

  /**
   * Checks the format of the ticker an imported row names.
   * @param stock - the id, or in import the ticker as written; an unknown ticker adds a stock.
   * @returns the issues of a ticker that is not in the format.
   */
  private tickerIssues(stock: unknown): Issue[] {
    if (typeof stock !== 'string') return [];
    const parsed = stockTicker.schema.safeParse(stock);
    return parsed.success ? [] : zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'stock' }));
  }

  /** Adds the ticker of its stock to a dividend. */
  private withTicker(dividend: DividendDto): DividendWithStock {
    return { ...dividend, stock: this.stocks.get(dividend.stock_id)?.ticker ?? '' };
  }

  /** Adds the ticker of its stock to a written dividend. */
  private tickerOf(result: Result<DividendDto>): Result<DividendWithStock> {
    return result.ok ? { ok: true, data: this.withTicker(result.data) } : result;
  }

  /**
   * The `stock` filter keeps the dividends of the stocks with those tickers, and search also finds a dividend by the
   * ticker of its stock.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: DividendFilter) {
    const options = super.toRepoFilter(filter);
    const oneOf = [...(options.oneOf ?? [])];
    const tickers = (filter?.stock ?? []).filter((ticker) => typeof ticker === 'string' && ticker.trim());
    if (tickers.length > 0) {
      const ids = tickers.map((ticker) => this.stocks.findByTicker(ticker)?.id).filter((id) => id !== undefined);
      // No stock has any of the tickers: no dividend matches.
      oneOf.push({ column: 'stock_id' as const, values: ids.length > 0 ? ids : [-1] });
    }
    const { search } = options;
    if (search) {
      const term = search.term.toUpperCase();
      const stockIds = this.stocks
        .choices()
        .filter((stock) => stock.ticker.includes(term))
        .map((stock) => stock.id);
      const found = [
        ...this.repository.export({ selection: { search }, sort: [] }),
        ...(stockIds.length > 0
          ? this.repository.export({ selection: { oneOf: [{ column: 'stock_id', values: stockIds }] }, sort: [] })
          : []),
      ];
      // No dividend matches: no id does.
      oneOf.push({ column: 'id' as const, values: found.length > 0 ? [...new Set(found.map((row) => row.id))] : [-1] });
    }
    return { ...options, search: undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
  }

  /**
   * Checks that the broker of a dividend is an institution of kind broker.
   * @param broker - the id, or in import the code or name; an institution that does not exist is reported elsewhere.
   * @returns the issue when the institution is of another kind.
   */
  private brokerIssues(broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!institution || institution.kind === 'broker') return [];
    return [{ field: 'broker_id', message: errorInstitutionKind('Broker', 'broker') }];
  }

  /**
   * Distinct values of an option column over every dividend; for `broker_id`, the ids of the brokers the dividends
   * were paid through, as text.
   * @param column - `stock` (the tickers of the stocks of the dividends, A→Z) or `broker_id`.
   * @returns the values, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column === 'broker_id') return this.repository.distinct(['broker_id']).map((row) => String(row.broker_id));
    if (column !== 'stock') return [];
    const used = new Set(this.repository.distinct(['stock_id']).map((row) => row.stock_id));
    return this.stocks
      .choices()
      .filter((stock) => used.has(stock.id))
      .map((stock) => stock.ticker);
  }

  /**
   * Sorting by broker orders dividends by the code of the broker, or its name when it has no code; sorting by `stock`
   * orders them by the ticker of the stock.
   */
  protected override toRepoSort(
    sortBy?: keyof DividendDto | 'stock',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<DividendDto>[] {
    const byStock = sortBy === 'stock' || sortBy === 'stock_id';
    const sort = super.toRepoSort(byStock ? 'stock_id' : sortBy, sortOrder);
    const rank = byStock ? this.stocks.choices().map((stock) => stock.id) : undefined;
    const ranked = sort.map((spec) => (rank && spec.column === 'stock_id' ? { ...spec, rank } : spec));
    return this.institutions.rankSort(ranked, 'broker_id', INSTITUTION_LABEL);
  }

  /**
   * Whether any dividend was paid through a broker.
   * @param brokerId - id of the institution.
   */
  hasBroker(brokerId: number): boolean {
    return this.repository.find({ broker_id: brokerId }).length > 0;
  }
}
