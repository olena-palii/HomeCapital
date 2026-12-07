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
import type { AccountTypeFilter } from './record-accounts';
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
    // An amount below zero is a refund: money that came back.
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    broker_id: institutionIdField('broker_id', institutions),
    // A dividend is written with the ticker of its stock; a ticker no stock has adds the stock.
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    account_id: recordAccountField(accounts),
    description: descriptionField(),
  }) as const satisfies FieldsOf<DividendDto>;

/** Why a dividend takes no account of another institution than its broker. */
export const errorAccountBroker = 'Account must be an account of the broker';

/**
 * The fields and the `refund`, `linked`, and `amount_range` list filters, which are not fields: they are only typed
 * here, so the filter DTO names them.
 */
type Fields = ReturnType<typeof fields> & { account_type: AccountTypeFilter } & {
  refund: RefundFilter;
  linked: LinkedFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'broker',
  'account_type',
  'account',
  'last_four',
  'stock',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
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

type BaseListOptions = NonNullable<Parameters<AccountRecordService<DividendDto, DividendInsert, Fields>['list']>[0]>;
/** What `list` takes: also the tickers of the stocks to keep, and `stock` as a sort column. */
type DividendListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  sortBy?: BaseListOptions['sortBy'] | 'stock';
};
type DividendList = ReturnType<AccountRecordService<DividendDto, DividendInsert, Fields>['list']>;

export class DividendService extends AccountRecordService<DividendDto, DividendInsert, Fields> {
  protected readonly recordsName = 'Dividends';
  /** A file names the account next to the broker of the record, by the name or the last four digits of the account. */
  protected override accountColumns = ['account_type', 'account', 'last_four'] as const;
  protected override accountNeedsName = true;
  protected override institutionColumn = 'broker';
  protected fields: Fields;
  /** A reversal is linked to the dividend it gives back, and keeps these values equal to it. */
  protected override refunds = { noun: 'dividend', name: 'reversal', mirrored: ['broker_id', 'stock_id'] };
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
    return ['date', 'account_id', 'broker_id', 'stock_id', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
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
    private readonly stocks: StockService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      institutions,
      stocks,
      this.now,
    ) as Fields;
  }

  /** A dividend with the ticker of its stock. */
  override get(id: number): DividendWithStock | null {
    const dividend = super.get(id);
    return dividend && this.withTicker(dividend);
  }

  /** The stock is named by its ticker; a ticker no stock has adds the stock. */
  override create(input: WithTicker<Partial<CreateInputOf<Fields>>>): Result<DividendWithStock> {
    // A dividend without a stock is answered as one with an empty ticker: "Stock is required".
    const stocked = input.stock === undefined && input.stock_id === undefined ? { ...input, stock: '' } : input;
    // A dividend added with an account and no broker is paid through the broker of the account.
    const account =
      stocked.broker_id === undefined && typeof stocked.account_id === 'number'
        ? this.accounts.get(stocked.account_id)
        : null;
    const named = account ? { ...stocked, broker_id: account.institution_id } : stocked;
    return this.stocks.withStock(named, (resolved) => this.tickerOf(super.create(resolved as CreateInputOf<Fields>)));
  }

  /** The stock is named by its ticker; a ticker no stock has adds the stock. */
  override update(id: number, patch: WithTicker<Partial<CreateInputOf<Fields>>>): Result<DividendWithStock> {
    return this.stocks.withStock(patch, (resolved) => this.tickerOf(super.update(id, resolved)));
  }

  /**
   * Exports the selected dividends; the selection may name the tickers of the stocks to keep and sort by `stock`, and
   * the columns may name `stock`, the ticker.
   */
  override export(
    selection: number[] | (DividendListOptions & { excludeIds?: number[] }),
    columns: (DividendField | 'amount' | 'currency')[],
  ): Result<string[][]> {
    type Base = AccountRecordService<DividendDto, DividendInsert, Fields>['export'];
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

  /** Lists dividends; the options may name the tickers of the stocks to keep and sort by `stock`. */
  override list(options: DividendListOptions = {}): DividendList {
    return super.list(options as BaseListOptions);
  }

  /** A dividend is paid through a broker. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [
      ...super.rowIssues(row),
      ...this.brokerIssues(row.broker_id),
      ...this.accountBrokerIssues(this.accountOf(row), row.broker_id),
      ...this.stocks.tickerIssues(row.stock_id),
    ];
  }

  /**
   * Checks that the account of a dividend is an account of its broker.
   * @param account - the account; none for a dividend without one.
   * @param broker - the id of the broker, or in import its code or name.
   * @returns the issue when the account is of another institution.
   */
  private accountBrokerIssues(account: { institution_id: number } | null | undefined, broker: unknown): Issue[] {
    const institution = this.institutions.find(broker);
    if (!account || !institution || account.institution_id === institution.id) return [];
    return [{ field: 'account_id', message: errorAccountBroker }];
  }

  /** The broker of a reversal with an account is the one of its account, not the one of its original. */
  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    return refund.account_id == null || refund.account_id === ''
      ? mirrored
      : mirrored.filter((key) => key !== 'broker_id');
  }

  /** A dividend is paid through a broker. */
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
        // A linked reversal without an account keeps the broker of the dividend it gives back, and has no account
        // to check; one with an account takes the broker as any dividend.
        const wrong = this.accountBrokerIssues(account, patch.broker_id ?? row.broker_id);
        if (wrong.length > 0) return { ok: false, issues: wrong };
      }
    }
    return this.stocks.withStock(patch, (resolved) => super.batchUpdate(selection, resolved));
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
      const ids = this.stocks.idsOf(tickers);
      // No stock has any of the tickers: no dividend matches.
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
