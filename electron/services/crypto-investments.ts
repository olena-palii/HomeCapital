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

const CRYPTO_EXCHANGE_DECIMALS = 8;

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
    asset_id: new ForeignIdField('asset_id', cryptoCurrencies, 'code').autoCreate(),
    operation: new EnumField('operation', investmentOperations),
    quantity: new PositiveNumberField('quantity', CRYPTO_EXCHANGE_DECIMALS),
    original_amount,
    original_currency,
    description: descriptionField(),
    transaction_id: transactionIdField(),
  } as const satisfies FieldsOf<CryptoInvestmentDto>;
};

type ListFiltersThatAreNotFields = { amount_range: AmountRangeFilter; transaction: TransactionLinkFilter };

type Fields = ReturnType<typeof fields> & ListFiltersThatAreNotFields;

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

const PAGE_SIZE_ALL = Number.MAX_SAFE_INTEGER;

export type CryptoInvestmentDto = InferSelectModel<typeof cryptoInvestments>;
export type CryptoInvestmentInsert = InferInsertModel<typeof cryptoInvestments>;
export type CryptoInvestmentListColumns = { price: number; converted_price: number | null };
export type CryptoInvestmentField =
  keyof CryptoInvestmentDto | keyof CryptoInvestmentListColumns | 'asset' | 'exchange';
export type CryptoInvestmentListRow = CryptoInvestmentDto & ConvertedColumns & CryptoInvestmentListColumns;
export type CryptoInvestmentWithAsset = CryptoInvestmentDto & { asset: string; price: number };

export type CryptoInvestmentSummary = TradeSummary;

function asBaseReadRepository(
  listViewWithConvertedPrice: ReadRepository<CryptoInvestmentListRow>,
): ReadRepository<CryptoInvestmentDto & ConvertedColumns> {
  return listViewWithConvertedPrice as unknown as ReadRepository<CryptoInvestmentDto & ConvertedColumns>;
}

type BaseService = ConvertedService<
  CryptoInvestmentDto,
  CryptoInvestmentInsert,
  Fields,
  never,
  CryptoInvestmentSummary
>;

type CryptoInvestmentInput<T> = T & { asset?: unknown; price?: unknown };

type CryptoInvestmentFilter = Omit<FilterDtoOf<Fields>, 'asset_id'> & { asset?: string[] };

type BaseListOptions = NonNullable<Parameters<BaseService['list']>[0]>;
type CryptoInvestmentListOptions = Omit<BaseListOptions, 'sortBy'> & {
  asset?: string[];
  sortBy?: BaseListOptions['sortBy'] | keyof CryptoInvestmentListColumns | 'asset';
};
type BaseList = ReturnType<BaseService['list']>;
type CryptoInvestmentListResult = Omit<BaseList, 'items'> & {
  items: (BaseList['items'][number] & Partial<CryptoInvestmentListColumns> & { price: number })[];
};

export class CryptoInvestmentService extends ConvertedService<
  CryptoInvestmentDto,
  CryptoInvestmentInsert,
  Fields,
  never,
  CryptoInvestmentSummary
> {
  protected fields: Fields;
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
    super(repository, asBaseReadRepository(readRepository), convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: PAGE_SIZE_ALL }).items.map((c) => c.code),
      institutions,
      cryptoCurrencies,
      this.now,
    ) as Fields;
  }

  override get(id: number): CryptoInvestmentWithAsset | null {
    const investment = super.get(id);
    return investment && this.withCode(investment);
  }

  override create(input: CryptoInvestmentInput<Partial<CreateInputOf<Fields>>>): Result<CryptoInvestmentWithAsset> {
    const { price: ignoredPrice, ...rest } = input;
    void ignoredPrice;
    const noAssetGiven = rest.asset === undefined && rest.asset_id === undefined;
    const emptyCodeFailsAsAssetRequired = noAssetGiven ? { ...rest, asset: '' } : rest;
    return this.cryptoCurrencies.withAsset(emptyCodeFailsAsAssetRequired, (resolved) =>
      this.codeOf(super.create(resolved as CreateInputOf<Fields>)),
    );
  }

  override update(
    id: number,
    patch: CryptoInvestmentInput<Partial<CreateInputOf<Fields>>>,
  ): Result<CryptoInvestmentWithAsset> {
    const { price: ignoredPrice, ...rest } = patch;
    void ignoredPrice;
    return this.cryptoCurrencies.withAsset(rest, (resolved) => this.codeOf(super.update(id, resolved)));
  }

  override list(options: CryptoInvestmentListOptions = {}): CryptoInvestmentListResult {
    const result = super.list(options as BaseListOptions);
    return { ...result, items: result.items.map((row) => ({ ...row, price: this.priceOf(row) })) };
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column === 'price') return (row) => String(this.priceOf(row as { original_amount: number; quantity: number }));
    return super.formatField(column);
  }

  override export(
    selection: number[] | (CryptoInvestmentListOptions & { excludeIds?: number[] }),
    columns: (CryptoInvestmentField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    return super.export(
      selection as Parameters<BaseService['export']>[0],
      columns as Parameters<BaseService['export']>[1],
    );
  }

  protected override summary(filter: FilterOptions<CryptoInvestmentDto & ConvertedColumns>): CryptoInvestmentSummary {
    return tradeSummary(this.readRepository, filter);
  }

  protected override unconvertedSummary(filter: CryptoInvestmentFilter, currency: string): CryptoInvestmentSummary {
    return unconvertedTradeSummary(this.repository, this.toRepoFilter(filter), currency);
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.exchangeKindIssues(row.exchange_id)];
  }

  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, CryptoInvestmentDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const issues = this.exchangeKindIssues(patch.exchange_id);
    if (issues.length > 0) return { ok: false, issues };
    return this.skippingLocked(selection, patch, (rows, changes) => super.batchUpdate(rows, changes));
  }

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

  protected override toRepoSort(
    sortBy?: keyof CryptoInvestmentDto | 'asset',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<CryptoInvestmentDto>[] {
    const byAsset = sortBy === 'asset' || sortBy === 'asset_id';
    const sort = super.toRepoSort(byAsset ? 'asset_id' : sortBy, sortOrder);
    const codeOrder = byAsset ? this.cryptoCurrencies.choices().map((crypto) => crypto.id) : undefined;
    const ranked = sort.map((spec) => (codeOrder && spec.column === 'asset_id' ? { ...spec, rank: codeOrder } : spec));
    return this.institutions.rankSort(ranked, 'exchange_id', INSTITUTION_LABEL);
  }

  hasExchange(exchangeId: number): boolean {
    return this.repository.find({ exchange_id: exchangeId }).length > 0;
  }

  quantitiesAt(date: string): Map<number, number> {
    const held = new Map<number, number>();
    const groups = this.repository.sum({
      ranges: [{ column: 'date', lte: date }],
      column: 'quantity',
      groupBy: ['asset_id', 'operation'],
    });
    for (const { asset_id, operation, sum } of groups)
      held.set(asset_id, (held.get(asset_id) ?? 0) + (operation === 'buy' ? 1 : -1) * (sum ?? 0));
    for (const [id, quantity] of held)
      held.set(id, Math.round(quantity * 10 ** CRYPTO_EXCHANGE_DECIMALS) / 10 ** CRYPTO_EXCHANGE_DECIMALS);
    return held;
  }

  private exchangeKindIssues(exchange: unknown): Issue[] {
    const institution = this.institutions.find(exchange);
    if (!institution || institution.kind === 'exchange') return [];
    return [{ field: 'exchange_id', message: errorNotExchange }];
  }

  private withCode(investment: CryptoInvestmentDto): CryptoInvestmentWithAsset {
    return {
      ...investment,
      asset: this.cryptoCurrencies.get(investment.asset_id)?.code ?? '',
      price: this.priceOf(investment),
    };
  }

  private priceOf(investment: { original_amount: number; quantity: number }): number {
    return priceOf(investment.original_amount, investment.quantity, CRYPTO_EXCHANGE_DECIMALS);
  }

  private codeOf(result: Result<CryptoInvestmentDto>): Result<CryptoInvestmentWithAsset> {
    return result.ok ? { ok: true, data: this.withCode(result.data) } : result;
  }
}
