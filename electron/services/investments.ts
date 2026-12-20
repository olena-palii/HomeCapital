import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { AssetClass, FilterOptions, investments, ReadRepository, Repository, SortSpec } from '@db';
import { assetClasses, investmentOperations } from '@db';
import {
  ConvertedService,
  EnumField,
  ForeignIdField,
  PositiveNumberField,
  convertibleFields,
  descriptionField,
  transactionIdField,
  TRANSACTION_DESCRIPTION,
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
  Result,
  TableSelection,
  TransactionLinkFilter,
  UpdateResult,
} from './core';
import { errorInstitutionKind, INSTITUTION_LABEL, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import { byAsset, priceOf, tradeLockedFields, tradeSummary, unconvertedTradeSummary } from './trades';
import type { TradeSummary } from './trades';

const QUANTITY_AND_PRICE_DECIMALS = 6;

const fields = (
  currencyCodes: readonly string[],
  institutions: InstitutionService,
  stocks: StockService,
  now: () => Date,
) => {
  const { date, original_amount, original_currency } = convertibleFields(currencyCodes, now);
  return {
    date,
    broker_id: institutionIdField('broker_id', institutions),
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    operation: new EnumField('operation', investmentOperations),
    quantity: new PositiveNumberField('quantity', QUANTITY_AND_PRICE_DECIMALS),
    original_amount,
    original_currency,
    description: descriptionField(),
    transaction_id: transactionIdField(),
  } as const satisfies FieldsOf<InvestmentDto>;
};

type ListFiltersThatAreNotFields = { amount_range: AmountRangeFilter; transaction: TransactionLinkFilter };

type Fields = ReturnType<typeof fields> & ListFiltersThatAreNotFields;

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

const STOCK_ASSET_CLASS = new EnumField('asset_class', assetClasses);

const PAGE_SIZE_ALL = Number.MAX_SAFE_INTEGER;

export type InvestmentDto = InferSelectModel<typeof investments>;
export type InvestmentInsert = InferInsertModel<typeof investments>;
export type InvestmentListColumns = { price: number; asset_class: AssetClass | null; converted_price: number | null };
export type InvestmentField = keyof InvestmentDto | keyof InvestmentListColumns | 'stock';
export type InvestmentListRow = InvestmentDto & ConvertedColumns & InvestmentListColumns;
export type InvestmentWithStock = InvestmentDto & { stock: string; price: number };

export type InvestmentSummary = TradeSummary;

function asBaseReadRepository(
  listViewWithAssetClassAndConvertedPrice: ReadRepository<InvestmentListRow>,
): ReadRepository<InvestmentDto & ConvertedColumns> {
  return listViewWithAssetClassAndConvertedPrice as unknown as ReadRepository<InvestmentDto & ConvertedColumns>;
}

type BaseService = ConvertedService<InvestmentDto, InvestmentInsert, Fields, never, InvestmentSummary>;

type InvestmentInput<T> = T & { stock?: unknown; price?: unknown };

type InvestmentFilter = FilterDtoOf<Fields> & { stock?: string[] };

type BaseListOptions = NonNullable<Parameters<BaseService['list']>[0]>;
type InvestmentListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  sortBy?: BaseListOptions['sortBy'] | keyof InvestmentListColumns | 'stock';
};
type BaseList = ReturnType<BaseService['list']>;
type InvestmentListResult = Omit<BaseList, 'items'> & {
  items: (BaseList['items'][number] & Partial<InvestmentListColumns> & { price: number })[];
};

export class InvestmentService extends ConvertedService<
  InvestmentDto,
  InvestmentInsert,
  Fields,
  never,
  InvestmentSummary
> {
  protected fields: Fields;
  protected duplicateKey = [
    'date',
    'broker_id',
    'stock_id',
    'operation',
    'quantity',
    'original_amount',
    'original_currency',
    'description',
  ] as const;
  protected searchColumns: (keyof InvestmentDto)[] = ['date', 'original_amount', 'description'];
  protected lockedFields: readonly string[] = tradeLockedFields('broker_id');
  protected get batchFields(): string[] {
    return ['date', 'broker_id', 'operation', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'asset_class') return (row) => STOCK_ASSET_CLASS.exportFormat(row.asset_class);
    if (column === 'price') return (row) => String(this.priceOf(row as { original_amount: number; quantity: number }));
    return super.formatField(column);
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<InvestmentDto>[];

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
    super(repository, asBaseReadRepository(readRepository), convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: PAGE_SIZE_ALL }).items.map((c) => c.code),
      institutions,
      stocks,
      this.now,
    ) as Fields;
  }

  private readonly writeListeners: (() => void)[] = [];

  onWritten(listener: () => void): void {
    this.writeListeners.push(listener);
  }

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

  override get(id: number): InvestmentWithStock | null {
    const investment = super.get(id);
    return investment && this.withTicker(investment);
  }

  override create(input: InvestmentInput<Partial<CreateInputOf<Fields>>>): Result<InvestmentWithStock> {
    const { price: ignoredPrice, ...rest } = input;
    void ignoredPrice;
    const noStockGiven = rest.stock === undefined && rest.stock_id === undefined;
    const emptyTickerFailsAsStockRequired = noStockGiven ? { ...rest, stock: '' } : rest;
    return this.stocks.withStock(emptyTickerFailsAsStockRequired, (resolved) =>
      this.tickerOf(super.create(resolved as CreateInputOf<Fields>)),
    );
  }

  override update(id: number, patch: InvestmentInput<Partial<CreateInputOf<Fields>>>): Result<InvestmentWithStock> {
    const { price: ignoredPrice, ...rest } = patch;
    void ignoredPrice;
    return this.stocks.withStock(rest, (resolved) => this.tickerOf(super.update(id, resolved)));
  }

  override list(options: InvestmentListOptions = {}): InvestmentListResult {
    const result = super.list(options as BaseListOptions);
    return { ...result, items: result.items.map((row) => ({ ...row, price: this.priceOf(row) })) };
  }

  override export(
    selection: number[] | (InvestmentListOptions & { excludeIds?: number[] }),
    columns: (InvestmentField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    return super.export(
      selection as Parameters<BaseService['export']>[0],
      columns as Parameters<BaseService['export']>[1],
    );
  }

  protected override summary(filter: FilterOptions<InvestmentDto & ConvertedColumns>): InvestmentSummary {
    return tradeSummary(this.readRepository, filter);
  }

  protected override unconvertedSummary(filter: InvestmentFilter, currency: string): InvestmentSummary {
    return unconvertedTradeSummary(this.repository, this.toRepoFilter(filter), currency);
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [
      ...super.rowIssues(row),
      ...this.brokerKindIssues(row.broker_id),
      ...this.stocks.tickerIssues(row.stock_id),
    ];
  }

  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, InvestmentDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const issues = this.brokerKindIssues(patch.broker_id);
    if (issues.length > 0) return { ok: false, issues };
    return this.skippingLocked(selection, patch, (rows, changes) => super.batchUpdate(rows, changes));
  }

  protected override toRepoFilter(filter: InvestmentFilter) {
    const options = super.toRepoFilter(filter);
    return byAsset(
      options,
      this.repository,
      'stock_id',
      filter?.stock,
      (labels) => this.stocks.idsOf(labels),
      (term) => this.stocks.idsMatching(term),
    );
  }

  override options(column: string): string[] {
    if (column === 'broker_id') return this.repository.distinct(['broker_id']).map((row) => String(row.broker_id));
    if (column !== 'stock') return [];
    const used = new Set(this.repository.distinct(['stock_id']).map((row) => row.stock_id));
    return this.stocks
      .choices()
      .filter((stock) => used.has(stock.id))
      .map((stock) => stock.ticker);
  }

  protected override toRepoSort(
    sortBy?: keyof InvestmentDto | 'stock',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<InvestmentDto>[] {
    const byStock = sortBy === 'stock' || sortBy === 'stock_id';
    const sort = super.toRepoSort(byStock ? 'stock_id' : sortBy, sortOrder);
    const tickerOrder = byStock ? this.stocks.choices().map((stock) => stock.id) : undefined;
    const ranked = sort.map((spec) =>
      tickerOrder && spec.column === 'stock_id' ? { ...spec, rank: tickerOrder } : spec,
    );
    return this.institutions.rankSort(ranked, 'broker_id', INSTITUTION_LABEL);
  }

  hasBroker(brokerId: number): boolean {
    return this.repository.find({ broker_id: brokerId }).length > 0;
  }

  private brokerKindIssues(broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!institution || institution.kind === 'broker') return [];
    return [{ field: 'broker_id', message: errorInstitutionKind('Broker', 'broker') }];
  }

  private withTicker(investment: InvestmentDto): InvestmentWithStock {
    return {
      ...investment,
      stock: this.stocks.get(investment.stock_id)?.ticker ?? '',
      price: this.priceOf(investment),
    };
  }

  private priceOf(investment: { original_amount: number; quantity: number }): number {
    return priceOf(investment.original_amount, investment.quantity, QUANTITY_AND_PRICE_DECIMALS);
  }

  private tickerOf(result: Result<InvestmentDto>): Result<InvestmentWithStock> {
    return result.ok ? { ok: true, data: this.withTicker(result.data) } : result;
  }
}
