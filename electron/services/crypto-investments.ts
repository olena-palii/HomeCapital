import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { cryptoInvestments, FilterOptions, ReadRepository, Repository, SortSpec } from '@db';
import { investmentOperations } from '@db';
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
import { INSTITUTION_LABEL, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import type { CryptoCurrencyService } from './crypto-currencies';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import { byAsset, priceOf, tradeLockedFields, tradeSummary, unconvertedTradeSummary } from './trades';
import type { TradeSummary } from './trades';

/** The most decimals of a quantity and of a price: what a crypto exchange counts to. */
const DECIMALS = 8;

/** Why the institution of a crypto investment is not a crypto exchange. */
export const errorNotExchange = 'Exchange must be a crypto exchange';

const fields = (
  currencyCodes: readonly string[],
  institutions: InstitutionService,
  cryptoCurrencies: CryptoCurrencyService,
  now: () => Date,
) => {
  const { date, original_amount, original_currency } = convertibleFields(currencyCodes, now);
  return {
    date,
    exchange_id: institutionIdField('exchange_id', institutions),
    // A crypto investment is written with the code of its crypto currency; a code no crypto currency has adds one.
    asset_id: new ForeignIdField('asset_id', cryptoCurrencies, 'code').autoCreate(),
    operation: new EnumField('operation', investmentOperations),
    quantity: new PositiveNumberField('quantity', DECIMALS),
    original_amount,
    original_currency,
    description: descriptionField(),
    transaction_id: transactionIdField(),
  } as const satisfies FieldsOf<CryptoInvestmentDto>;
};

/**
 * The fields and the list filters `amount_range` and `transaction` (Linked to a transaction), which are not fields:
 * they are only typed here, so the filter DTO names them.
 */
type Fields = ReturnType<typeof fields> & { amount_range: AmountRangeFilter; transaction: TransactionLinkFilter };

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'exchange',
  'asset',
  'operation',
  'quantity',
  'price',
  'converted_price',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as const;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type CryptoInvestmentDto = InferSelectModel<typeof cryptoInvestments>;
export type CryptoInvestmentInsert = InferInsertModel<typeof cryptoInvestments>;
/** Columns of the list view beyond the stored and the converted ones. */
export type CryptoInvestmentListColumns = { price: number; converted_price: number | null };
/** A column of a crypto investment; `asset` is the code of its crypto currency, `exchange` the name of its exchange. */
export type CryptoInvestmentField =
  keyof CryptoInvestmentDto | keyof CryptoInvestmentListColumns | 'asset' | 'exchange';
/** A crypto investment of the list view: with its converted amount, its price, and its price converted. */
export type CryptoInvestmentListRow = CryptoInvestmentDto & ConvertedColumns & CryptoInvestmentListColumns;
/** A crypto investment with the code of its crypto currency and its price. */
export type CryptoInvestmentWithAsset = CryptoInvestmentDto & { asset: string; price: number };

/** The totals of the matching crypto investments: of the buys and of the sales, each counting its own. */
export type CryptoInvestmentSummary = TradeSummary;

type BaseService = ConvertedService<
  CryptoInvestmentDto,
  CryptoInvestmentInsert,
  Fields,
  never,
  CryptoInvestmentSummary
>;

/**
 * What a crypto investment is written with: the asset is the id of a crypto currency, or its code as typed, which
 * adds the crypto currency when new; a price sent is ignored.
 */
type CryptoInvestmentInput<T> = T & { asset?: unknown; price?: unknown };

/** The filter of the list: the fields' filters, with the codes of the crypto currencies to keep. */
type CryptoInvestmentFilter = Omit<FilterDtoOf<Fields>, 'asset_id'> & { asset?: string[] };

type BaseListOptions = NonNullable<Parameters<BaseService['list']>[0]>;
/** What `list` takes: also the codes of the crypto currencies to keep, and the columns of the list view as sort columns. */
type CryptoInvestmentListOptions = Omit<BaseListOptions, 'sortBy'> & {
  asset?: string[];
  sortBy?: BaseListOptions['sortBy'] | keyof CryptoInvestmentListColumns | 'asset';
};
type BaseList = ReturnType<BaseService['list']>;
/** The answer of `list`: every row has its price; with a default currency, also the columns of the list view. */
type CryptoInvestmentListResult = Omit<BaseList, 'items'> & {
  items: (BaseList['items'][number] & Partial<CryptoInvestmentListColumns> & { price: number })[];
};

/**
 * Buys and sales of crypto currencies at a crypto exchange; the price is worked out of the amount and the quantity,
 * never stored.
 */
export class CryptoInvestmentService extends ConvertedService<
  CryptoInvestmentDto,
  CryptoInvestmentInsert,
  Fields,
  never,
  CryptoInvestmentSummary
> {
  protected fields: Fields;
  /** Fields that make two crypto investments the same operation when importing. */
  protected duplicateKey = [
    'date',
    'exchange_id',
    'asset_id',
    'operation',
    'quantity',
    'original_amount',
    'original_currency',
    'description',
  ] as const;
  protected searchColumns: (keyof CryptoInvestmentDto)[] = ['date', 'original_amount', 'description'];
  protected lockedFields: readonly string[] = tradeLockedFields('exchange_id');
  protected get batchFields(): string[] {
    return ['date', 'exchange_id', 'operation', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<CryptoInvestmentDto>[];

  constructor(
    repository: Repository<CryptoInvestmentDto, CryptoInvestmentInsert>,
    readRepository: ReadRepository<CryptoInvestmentListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly institutions: InstitutionService,
    private readonly cryptoCurrencies: CryptoCurrencyService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(
      repository,
      // The list view has the converted price besides the base columns.
      readRepository as unknown as ReadRepository<CryptoInvestmentDto & ConvertedColumns>,
      convertedRepository,
      rates,
      currencies,
      now,
    );
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      institutions,
      cryptoCurrencies,
      this.now,
    ) as Fields;
  }

  /** A crypto investment with the code of its crypto currency. */
  override get(id: number): CryptoInvestmentWithAsset | null {
    const investment = super.get(id);
    return investment && this.withCode(investment);
  }

  /** The asset is named by its code; a code no crypto currency has adds one. A price sent is ignored. */
  override create(input: CryptoInvestmentInput<Partial<CreateInputOf<Fields>>>): Result<CryptoInvestmentWithAsset> {
    const { price: ignored, ...rest } = input;
    void ignored;
    // A crypto investment without an asset is answered as one with an empty code: "Asset is required".
    const named = rest.asset === undefined && rest.asset_id === undefined ? { ...rest, asset: '' } : rest;
    return this.cryptoCurrencies.withAsset(named, (resolved) =>
      this.codeOf(super.create(resolved as CreateInputOf<Fields>)),
    );
  }

  /** The asset is named by its code; a code no crypto currency has adds one. A price sent is ignored. */
  override update(
    id: number,
    patch: CryptoInvestmentInput<Partial<CreateInputOf<Fields>>>,
  ): Result<CryptoInvestmentWithAsset> {
    const { price: ignored, ...rest } = patch;
    void ignored;
    return this.cryptoCurrencies.withAsset(rest, (resolved) => this.codeOf(super.update(id, resolved)));
  }

  /** Lists crypto investments with their prices; with a default currency, each row also has its converted price. */
  override list(options: CryptoInvestmentListOptions = {}): CryptoInvestmentListResult {
    const result = super.list(options as BaseListOptions);
    return { ...result, items: result.items.map((row) => ({ ...row, price: this.priceOf(row) })) };
  }

  /** The price is worked out. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'price') return (row) => String(this.priceOf(row as { original_amount: number; quantity: number }));
    return super.formatField(column);
  }

  /**
   * Exports the selected crypto investments; the selection may name the codes of the crypto currencies to keep, and
   * the columns may name `asset`, `exchange`, and the columns of the list view.
   */
  override export(
    selection: number[] | (CryptoInvestmentListOptions & { excludeIds?: number[] }),
    columns: (CryptoInvestmentField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    return super.export(
      selection as Parameters<BaseService['export']>[0],
      columns as Parameters<BaseService['export']>[1],
    );
  }

  /** The buys and the sales are summed apart, each with the crypto investments it counts. */
  protected override summary(filter: FilterOptions<CryptoInvestmentDto & ConvertedColumns>): CryptoInvestmentSummary {
    return tradeSummary(this.readRepository, filter);
  }

  /** In a currency the crypto investments are not converted into, every matching buy and sale is unconverted. */
  protected override unconvertedSummary(filter: CryptoInvestmentFilter, currency: string): CryptoInvestmentSummary {
    return unconvertedTradeSummary(this.repository, this.toRepoFilter(filter), currency);
  }

  /** A crypto investment is made at a crypto exchange. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.exchangeIssues(row.exchange_id)];
  }

  /** A crypto investment is made at a crypto exchange; one made of a transaction keeps the values it takes from it, and is counted in `locked`. */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, CryptoInvestmentDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const issues = this.exchangeIssues(patch.exchange_id);
    if (issues.length > 0) return { ok: false, issues };
    return this.skippingLocked(selection, patch, (rows, changes) => super.batchUpdate(rows, changes));
  }

  /**
   * The `asset` filter keeps the crypto investments of the crypto currencies with those codes, and search also finds
   * a crypto investment by the code and the name of its crypto currency.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: CryptoInvestmentFilter) {
    const options = super.toRepoFilter(filter);
    return byAsset(
      options,
      this.repository,
      'asset_id',
      filter?.asset,
      (labels) => this.cryptoCurrencies.idsOf(labels),
      (term) => this.cryptoCurrencies.idsMatching(term),
    );
  }

  /**
   * Distinct values of an option column over every crypto investment.
   * @param column - `asset` (the codes of the crypto currencies of the crypto investments, A→Z) or `exchange_id`
   *   (the ids of their exchanges, as text).
   * @returns the values, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column === 'exchange_id')
      return this.repository.distinct(['exchange_id']).map((row) => String(row.exchange_id));
    if (column !== 'asset') return [];
    const used = new Set(this.repository.distinct(['asset_id']).map((row) => row.asset_id));
    return this.cryptoCurrencies
      .choices()
      .filter((crypto) => used.has(crypto.id))
      .map((crypto) => crypto.code);
  }

  /**
   * Sorting by exchange orders crypto investments by the name of the exchange; sorting by `asset` orders them by the
   * code of the crypto currency.
   */
  protected override toRepoSort(
    sortBy?: keyof CryptoInvestmentDto | 'asset',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<CryptoInvestmentDto>[] {
    const byAsset = sortBy === 'asset' || sortBy === 'asset_id';
    const sort = super.toRepoSort(byAsset ? 'asset_id' : sortBy, sortOrder);
    const rank = byAsset ? this.cryptoCurrencies.choices().map((crypto) => crypto.id) : undefined;
    const ranked = sort.map((spec) => (rank && spec.column === 'asset_id' ? { ...spec, rank } : spec));
    return this.institutions.rankSort(ranked, 'exchange_id', INSTITUTION_LABEL);
  }

  /**
   * Whether any crypto investment was made at an exchange.
   * @param exchangeId - id of the institution.
   */
  hasExchange(exchangeId: number): boolean {
    return this.repository.find({ exchange_id: exchangeId }).length > 0;
  }

  /**
   * What was bought less what was sold of each crypto currency, by the crypto investments up to the end of a day.
   * @param date - the day, `YYYY-MM-DD`.
   * @returns the quantity by the id of the crypto currency, to eight decimals; one without crypto investments is
   * left out.
   */
  quantitiesAt(date: string): Map<number, number> {
    const held = new Map<number, number>();
    const groups = this.repository.sum({
      ranges: [{ column: 'date', lte: date }],
      column: 'quantity',
      groupBy: ['asset_id', 'operation'],
    });
    for (const { asset_id, operation, sum } of groups)
      held.set(asset_id, (held.get(asset_id) ?? 0) + (operation === 'buy' ? 1 : -1) * (sum ?? 0));
    for (const [id, quantity] of held) held.set(id, Math.round(quantity * 1e8) / 1e8);
    return held;
  }

  /**
   * Checks that the institution of a crypto investment is a crypto exchange.
   * @param exchange - the id, or in import the name; an institution that does not exist is reported elsewhere.
   * @returns the issue when the institution is of another kind.
   */
  private exchangeIssues(exchange: unknown): Issue[] {
    const institution = this.institutions.find(exchange);
    if (!institution || institution.kind === 'exchange') return [];
    return [{ field: 'exchange_id', message: errorNotExchange }];
  }

  /** Adds the code of its crypto currency and its price to a crypto investment. */
  private withCode(investment: CryptoInvestmentDto): CryptoInvestmentWithAsset {
    return {
      ...investment,
      asset: this.cryptoCurrencies.get(investment.asset_id)?.code ?? '',
      price: this.priceOf(investment),
    };
  }

  /** The price of a crypto investment: its amount divided by its quantity. */
  private priceOf(investment: { original_amount: number; quantity: number }): number {
    return priceOf(investment.original_amount, investment.quantity, DECIMALS);
  }

  /** Adds the code of its crypto currency to a written crypto investment. */
  private codeOf(result: Result<CryptoInvestmentDto>): Result<CryptoInvestmentWithAsset> {
    return result.ok ? { ok: true, data: this.withCode(result.data) } : result;
  }
}
