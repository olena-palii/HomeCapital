import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { dividends, ReadRepository, Repository, SortSpec } from '@db';
import { refundFields, transactionIdField, descriptionField, ForeignIdField, TRANSACTION_DESCRIPTION } from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  FieldsOf,
  FilterDtoOf,
  Issue,
  LinkedFilter,
  RefundFilter,
  AmountRangeFilter,
  Result,
  TableSelection,
  UpdateResult,
  TransactionLinkFilter,
} from './core';
import { errorInstitutionKind, INSTITUTION_LABEL, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import { AccountRecordService, recordAccountField } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  institutions: InstitutionService,
  stocks: StockService,
  now: () => Date,
) =>
  ({
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    broker_id: institutionIdField('broker_id', institutions),
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    account_id: recordAccountField(accounts),
    description: descriptionField(),
  }) as const satisfies FieldsOf<DividendDto>;

export const errorAccountBroker = 'Account must be an account of the broker';

type ListOnlyFilters = {
  refund: RefundFilter;
  linked: LinkedFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

type Fields = ReturnType<typeof fields> & ListOnlyFilters;

const EXPORT_COLUMNS = [
  'date',
  'broker',
  'account',
  'account_number',
  'stock',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as const;

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const NO_MATCH_IDS = [-1];

const EMPTY_TICKER_IS_REQUIRED = '';

export type DividendDto = InferSelectModel<typeof dividends>;
export type DividendInsert = InferInsertModel<typeof dividends>;
export type DividendField = keyof DividendDto | 'stock';
export type DividendListRow = DividendDto & ConvertedColumns;
export type DividendWithStock = DividendDto & { stock: string };

type WithTicker<T> = T & { stock?: unknown };

type DividendFilter = FilterDtoOf<Fields> & { stock?: string[] };

type BaseListOptions = NonNullable<Parameters<AccountRecordService<DividendDto, DividendInsert, Fields>['list']>[0]>;
type DividendListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  sortBy?: BaseListOptions['sortBy'] | 'stock';
};
type DividendList = ReturnType<AccountRecordService<DividendDto, DividendInsert, Fields>['list']>;

export class DividendService extends AccountRecordService<DividendDto, DividendInsert, Fields> {
  protected readonly recordsName = 'Dividends';
  protected override accountColumns = ['account', 'account_number'] as const;
  protected override accountNeedsName = true;
  protected override institutionColumn = 'broker';
  protected fields: Fields;
  protected override refunds = { noun: 'dividend', name: 'reversal', mirrored: ['broker_id', 'stock_id'] };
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
    return ['date', 'account_id', 'broker_id', 'stock_id', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<DividendDto>[];

  constructor(
    repository: Repository<DividendDto, DividendInsert>,
    readRepository: ReadRepository<DividendListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly institutions: InstitutionService,
    private readonly stocks: StockService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      institutions,
      stocks,
      this.now,
    ) as Fields;
  }

  override get(id: number): DividendWithStock | null {
    const dividend = super.get(id);
    return dividend && this.withTicker(dividend);
  }

  override create(input: WithTicker<Partial<CreateInputOf<Fields>>>): Result<DividendWithStock> {
    const noStockSent = input.stock === undefined && input.stock_id === undefined;
    const stocked = noStockSent ? { ...input, stock: EMPTY_TICKER_IS_REQUIRED } : input;
    const accountGivingBroker =
      stocked.broker_id === undefined && typeof stocked.account_id === 'number'
        ? this.accounts.get(stocked.account_id)
        : null;
    const named = accountGivingBroker ? { ...stocked, broker_id: accountGivingBroker.institution_id } : stocked;
    return this.stocks.withStock(named, (resolved) => this.tickerOf(super.create(resolved as CreateInputOf<Fields>)));
  }

  override update(id: number, patch: WithTicker<Partial<CreateInputOf<Fields>>>): Result<DividendWithStock> {
    return this.stocks.withStock(patch, (resolved) => this.tickerOf(super.update(id, resolved)));
  }

  override export(
    selection: number[] | (DividendListOptions & { excludeIds?: number[] }),
    columns: (DividendField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    type Base = AccountRecordService<DividendDto, DividendInsert, Fields>['export'];
    return super.export(selection as Parameters<Base>[0], columns as Parameters<Base>[1]);
  }

  override batchValues(selection: TableSelection<FilterDtoOf<Fields>, DividendDto>): Result<Record<string, unknown>> {
    const result = super.batchValues(selection);
    if (!result.ok) return result;
    const id = result.data.stock_id;
    return {
      ok: true,
      data: { ...result.data, stock: typeof id === 'number' ? (this.stocks.get(id)?.ticker ?? null) : null },
    };
  }

  override list(options: DividendListOptions = {}): DividendList {
    return super.list(options as BaseListOptions);
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [
      ...super.rowIssues(row),
      ...this.brokerIssues(row.broker_id),
      ...this.accountBrokerIssues(this.accountOf(row), row.broker_id),
      ...this.stocks.tickerIssues(row.stock_id),
    ];
  }

  private accountBrokerIssues(account: { institution_id: number } | null | undefined, broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!account || !institution || account.institution_id === institution.id) return [];
    return [{ field: 'account_id', message: errorAccountBroker }];
  }

  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    return refund.account_id == null || refund.account_id === ''
      ? mirrored
      : mirrored.filter((key) => key !== 'broker_id');
  }

  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, DividendDto>,
    patch: WithTicker<Partial<CreateInputOf<Fields>>>,
  ): Result<UpdateResult> {
    const issues = this.brokerIssues(patch.broker_id);
    if (issues.length > 0) return { ok: false, issues };
    if (patch.broker_id !== undefined || patch.account_id !== undefined) {
      const target = typeof patch.account_id === 'number' ? this.accounts.get(patch.account_id) : null;
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      for (const row of selected) {
        const account =
          patch.account_id !== undefined ? target : row.account_id === null ? null : this.accounts.get(row.account_id);
        const wrong = this.accountBrokerIssues(account, patch.broker_id ?? row.broker_id);
        if (wrong.length > 0) return { ok: false, issues: wrong };
      }
    }
    return this.stocks.withStock(patch, (resolved) => super.batchUpdate(selection, resolved));
  }

  private withTicker(dividend: DividendDto): DividendWithStock {
    return { ...dividend, stock: this.stocks.get(dividend.stock_id)?.ticker ?? '' };
  }

  private tickerOf(result: Result<DividendDto>): Result<DividendWithStock> {
    return result.ok ? { ok: true, data: this.withTicker(result.data) } : result;
  }

  protected override toRepoFilter(filter: DividendFilter) {
    const options = super.toRepoFilter(filter);
    const oneOf = [...(options.oneOf ?? [])];
    const tickers = (filter?.stock ?? []).filter((ticker) => typeof ticker === 'string' && ticker.trim());
    if (tickers.length > 0) {
      const ids = this.stocks.idsOf(tickers);
      oneOf.push({ column: 'stock_id' as const, values: ids.length > 0 ? ids : NO_MATCH_IDS });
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
      oneOf.push({
        column: 'id' as const,
        values: found.length > 0 ? [...new Set(found.map((row) => row.id))] : NO_MATCH_IDS,
      });
    }
    return { ...options, search: undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
  }

  private brokerIssues(broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!institution || institution.kind === 'broker') return [];
    return [{ field: 'broker_id', message: errorInstitutionKind('Broker', 'broker') }];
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
    sortBy?: keyof DividendDto | 'stock',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<DividendDto>[] {
    const byStock = sortBy === 'stock' || sortBy === 'stock_id';
    const sort = super.toRepoSort(byStock ? 'stock_id' : sortBy, sortOrder);
    const rank = byStock ? this.stocks.choices().map((stock) => stock.id) : undefined;
    const ranked = sort.map((spec) => (rank && spec.column === 'stock_id' ? { ...spec, rank } : spec));
    return this.institutions.rankSort(ranked, 'broker_id', INSTITUTION_LABEL);
  }

  hasBroker(brokerId: number): boolean {
    return this.repository.find({ broker_id: brokerId }).length > 0;
  }
}
