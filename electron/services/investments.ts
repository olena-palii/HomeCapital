import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  AssetClass,
  FilterOptions,
  InvestmentOperation,
  investments,
  ReadRepository,
  Repository,
  SortSpec,
} from '@db';
import { investmentOperations } from '@db';
import {
  ConvertedService,
  EnumField,
  ForeignIdField,
  NonNegativeNumberField,
  PositiveNumberField,
  convertibleFields,
  descriptionField,
} from './core';
import type {
  AmountRangeFilter,
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  FieldsOf,
  FilterDtoOf,
  Issue,
  ListSummary,
  Result,
  TableSelection,
  UpdateResult,
} from './core';
import { errorInstitutionKind, INSTITUTION_LABEL, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

/** The most decimals of a quantity and of a price. */
const DECIMALS = 6;

const fields = (
  currencyCodes: readonly string[],
  institutions: InstitutionService,
  stocks: StockService,
  now: () => Date,
) => {
  const { date, original_currency } = convertibleFields(currencyCodes, now);
  return {
    date,
    broker_id: institutionIdField('broker_id', institutions),
    // An investment is written with the ticker of its stock; a ticker no stock has adds the stock.
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    operation: new EnumField('operation', investmentOperations),
    quantity: new PositiveNumberField('quantity', DECIMALS),
    price: new NonNegativeNumberField('price', DECIMALS),
    original_currency,
    description: descriptionField(),
  } as const satisfies Omit<FieldsOf<InvestmentDto>, 'original_amount'>;
};

/** The fields and the `amount_range` list filter, which is not a field: it is only typed here, so the filter DTO names it. */
type Fields = ReturnType<typeof fields> & { amount_range: AmountRangeFilter };

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'broker',
  'stock',
  'operation',
  'quantity',
  'price',
  'converted_price',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'asset_class',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type InvestmentDto = InferSelectModel<typeof investments>;
export type InvestmentInsert = InferInsertModel<typeof investments>;
/** Columns of the list view beyond the stored and the converted ones. */
export type InvestmentListColumns = { asset_class: AssetClass | null; converted_price: number | null };
/** A column of an investment; `stock` is the ticker of its stock. */
export type InvestmentField = keyof InvestmentDto | keyof InvestmentListColumns | 'stock';
/** An investment of the list view: with its converted proceeds, the asset class of its stock, and its price converted. */
export type InvestmentListRow = InvestmentDto & ConvertedColumns & InvestmentListColumns;
/** An investment with the ticker of its stock. */
export type InvestmentWithStock = InvestmentDto & { stock: string };

/** The totals of the matching investments: of the buys and of the sales, each counting its own investments. */
export type InvestmentSummary = { buy: ListSummary; sell: ListSummary };

/** The base service, for the types of its methods. */
type BaseService = ConvertedService<InvestmentDto, InvestmentInsert, Fields, never, InvestmentSummary>;

/**
 * What an investment is written with: the stock is its id, or its ticker as typed, which adds the stock when new; an
 * original amount sent is ignored.
 */
type InvestmentInput<T> = T & { stock?: unknown; original_amount?: unknown };

/** The filter of the list: the fields' filters, and the tickers of the stocks to keep. */
type InvestmentFilter = FilterDtoOf<Fields> & { stock?: string[] };

type BaseListOptions = NonNullable<Parameters<BaseService['list']>[0]>;
/** What `list` takes: also the tickers of the stocks to keep, and the columns of the list view as sort columns. */
type InvestmentListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  sortBy?: BaseListOptions['sortBy'] | keyof InvestmentListColumns | 'stock';
};
type BaseList = ReturnType<BaseService['list']>;
/** The answer of `list`: with a default currency, every row has the columns of the list view. */
type InvestmentListResult = Omit<BaseList, 'items'> & {
  items: (BaseList['items'][number] & Partial<InvestmentListColumns>)[];
};

/**
 * The proceeds of an investment: quantity × price, rounded to cents.
 * @param quantity - number of shares.
 * @param price - price of one share.
 */
function proceeds(quantity: number, price: number): number {
  return Math.round(quantity * price * 100) / 100;
}

/** Buys and sales of stocks at a broker; the original amount is the proceeds, computed and never entered. */
export class InvestmentService extends ConvertedService<
  InvestmentDto,
  InvestmentInsert,
  Fields,
  never,
  InvestmentSummary
> {
  protected fields: Fields;
  /** Fields that make two investments the same operation when importing. */
  protected duplicateKey = [
    'date',
    'broker_id',
    'stock_id',
    'operation',
    'quantity',
    'price',
    'original_currency',
    'description',
  ] as const;
  protected searchColumns: (keyof InvestmentDto)[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'broker_id', 'operation', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<InvestmentDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<InvestmentDto, InvestmentInsert>,
    readRepository: ReadRepository<InvestmentListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly institutions: InstitutionService,
    private readonly stocks: StockService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(
      repository,
      // The list view has the asset class of the stock and the converted price besides the base columns.
      readRepository as unknown as ReadRepository<InvestmentDto & ConvertedColumns>,
      convertedRepository,
      rates,
      currencies,
      now,
    );
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      institutions,
      stocks,
      this.now,
    ) as Fields;
  }

  /** Called after every write of investments. */
  private readonly writeListeners: (() => void)[] = [];

  /**
   * Registers a listener called after investments were written: by hand, in bulk, or by an import.
   * @param listener - called with no arguments.
   */
  onWritten(listener: () => void): void {
    this.writeListeners.push(listener);
  }

  /**
   * The earliest investment of every stock that has any.
   * @returns the date `YYYY-MM-DD` by stock id.
   */
  earliestByStock(): Map<number, string> {
    const earliest = new Map<number, string>();
    for (const { stock_id, date } of this.repository.distinct(['stock_id', 'date'])) {
      const known = earliest.get(stock_id);
      if (known === undefined || date < known) earliest.set(stock_id, date);
    }
    return earliest;
  }

  protected override afterWrite(rows: InvestmentDto[]): void {
    super.afterWrite(rows);
    for (const listener of this.writeListeners) listener();
  }

  /** An investment with the ticker of its stock. */
  override get(id: number): InvestmentWithStock | null {
    const investment = super.get(id);
    return investment && this.withTicker(investment);
  }

  /** The stock is named by its ticker; a ticker no stock has adds the stock. The proceeds are computed. */
  override create(input: InvestmentInput<Partial<CreateInputOf<Fields>>>): Result<InvestmentWithStock> {
    // An investment without a stock is answered as one with an empty ticker: "Stock is required".
    const named = input.stock === undefined && input.stock_id === undefined ? { ...input, stock: '' } : input;
    return this.stocks.withStock(named, (resolved) => this.tickerOf(super.create(resolved as CreateInputOf<Fields>)));
  }

  /**
   * The stock is named by its ticker; a ticker no stock has adds the stock. The proceeds sent are ignored: they are
   * computed from the quantity and the price, the stored ones or the new.
   */
  override update(id: number, patch: InvestmentInput<Partial<CreateInputOf<Fields>>>): Result<InvestmentWithStock> {
    const { original_amount: ignored, ...rest } = patch;
    void ignored;
    return this.stocks.withStock(rest, (resolved) => {
      const stored = super.get(id);
      if (!stored) return this.tickerOf(super.update(id, resolved));
      const quantity = resolved.quantity ?? stored.quantity;
      const price = resolved.price ?? stored.price;
      const computed =
        typeof quantity === 'number' && typeof price === 'number' ? { original_amount: proceeds(quantity, price) } : {};
      return this.tickerOf(super.update(id, { ...resolved, ...computed }));
    });
  }

  /**
   * Lists investments; with a default currency, each row also has the asset class of its stock and its converted
   * price, and the summary has the totals of the buys and of the sales.
   */
  override list(options: InvestmentListOptions = {}): InvestmentListResult {
    return super.list(options as BaseListOptions);
  }

  /**
   * Exports the selected investments; the selection may name the tickers of the stocks to keep, and the columns may
   * name `stock`, the ticker, and the columns of the list view.
   */
  override export(
    selection: number[] | (InvestmentListOptions & { excludeIds?: number[] }),
    columns: (InvestmentField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    return super.export(
      selection as Parameters<BaseService['export']>[0],
      columns as Parameters<BaseService['export']>[1],
    );
  }

  /** The buys and the sales are summed apart, each with the investments it counts. */
  protected override summary(filter: FilterOptions<InvestmentDto & ConvertedColumns>): InvestmentSummary {
    const currency = String(filter.filter?.currency);
    const part = (operation: InvestmentOperation): ListSummary => {
      const totals = this.readRepository.totals({
        ...filter,
        filter: { ...filter.filter, operation },
        column: 'amount',
      });
      return { totalAmount: totals.sum, currency, unconverted: totals.count - totals.filled, count: totals.count };
    };
    return { buy: part('buy'), sell: part('sell') };
  }

  /** In a currency the investments are not converted into, every matching buy and sale is unconverted. */
  protected override unconvertedSummary(filter: InvestmentFilter, currency: string): InvestmentSummary {
    const repo = this.toRepoFilter(filter);
    const part = (operation: InvestmentOperation): ListSummary => {
      const { count } = this.repository.totals({
        ...repo,
        filter: { ...repo.filter, operation },
        column: 'original_amount',
      });
      return { totalAmount: 0, currency, unconverted: count, count };
    };
    return { buy: part('buy'), sell: part('sell') };
  }

  /** An investment is made through a broker, for a stock whose ticker has the format. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.brokerIssues(row.broker_id), ...this.stocks.tickerIssues(row.stock_id)];
  }

  /** An investment is made through a broker. */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, InvestmentDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const issues = this.brokerIssues(patch.broker_id);
    if (issues.length > 0) return { ok: false, issues };
    return super.batchUpdate(selection, patch);
  }

  /**
   * The `stock` filter keeps the investments of the stocks with those tickers, and search also finds an investment by
   * the ticker of its stock.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: InvestmentFilter) {
    const options = super.toRepoFilter(filter);
    const oneOf = [...(options.oneOf ?? [])];
    const tickers = (filter?.stock ?? []).filter((ticker) => typeof ticker === 'string' && ticker.trim());
    if (tickers.length > 0) {
      const ids = this.stocks.idsOf(tickers);
      // No stock has any of the tickers: no investment matches.
      oneOf.push({ column: 'stock_id' as const, values: ids.length > 0 ? ids : [-1] });
    }
    const { search } = options;
    if (search) {
      const stockIds = this.stocks.idsMatching(search.term);
      const found = [
        ...this.repository.export({ selection: { search }, sort: [] }),
        ...(stockIds.length > 0
          ? this.repository.export({ selection: { oneOf: [{ column: 'stock_id', values: stockIds }] }, sort: [] })
          : []),
      ];
      // No investment matches: no id does.
      oneOf.push({ column: 'id' as const, values: found.length > 0 ? [...new Set(found.map((row) => row.id))] : [-1] });
    }
    return { ...options, search: undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
  }

  /**
   * Distinct values of an option column over every investment.
   * @param column - `stock` (the tickers of the stocks of the investments, A→Z) or `broker_id` (the ids of their
   *   brokers, as text).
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
   * Sorting by broker orders investments by the code of the broker, or its name when it has no code; sorting by
   * `stock` orders them by the ticker of the stock.
   */
  protected override toRepoSort(
    sortBy?: keyof InvestmentDto | 'stock',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<InvestmentDto>[] {
    const byStock = sortBy === 'stock' || sortBy === 'stock_id';
    const sort = super.toRepoSort(byStock ? 'stock_id' : sortBy, sortOrder);
    const rank = byStock ? this.stocks.choices().map((stock) => stock.id) : undefined;
    const ranked = sort.map((spec) => (rank && spec.column === 'stock_id' ? { ...spec, rank } : spec));
    return this.institutions.rankSort(ranked, 'broker_id', INSTITUTION_LABEL);
  }

  /**
   * Whether any investment was made through a broker.
   * @param brokerId - id of the institution.
   */
  hasBroker(brokerId: number): boolean {
    return this.repository.find({ broker_id: brokerId }).length > 0;
  }

  /** An update also writes the proceeds `update` computed. */
  protected override get updateSchema() {
    return super.updateSchema.extend({ original_amount: z.number().optional() });
  }

  /** The proceeds are computed from the quantity and the price. */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return { ...row, original_amount: proceeds(row.quantity as number, row.price as number) };
  }

  /**
   * Checks that the broker of an investment is an institution of kind broker.
   * @param broker - the id, or in import the code or name; an institution that does not exist is reported elsewhere.
   * @returns the issue when the institution is of another kind.
   */
  private brokerIssues(broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!institution || institution.kind === 'broker') return [];
    return [{ field: 'broker_id', message: errorInstitutionKind('Broker', 'broker') }];
  }

  /** Adds the ticker of its stock to an investment. */
  private withTicker(investment: InvestmentDto): InvestmentWithStock {
    return { ...investment, stock: this.stocks.get(investment.stock_id)?.ticker ?? '' };
  }

  /** Adds the ticker of its stock to a written investment. */
  private tickerOf(result: Result<InvestmentDto>): Result<InvestmentWithStock> {
    return result.ok ? { ok: true, data: this.withTicker(result.data) } : result;
  }
}
