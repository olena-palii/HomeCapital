import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { origins } from '@db';
import type { FilterOptions, ListResult, Origin, Repository, SortSpec, stockPrices, stockPriceSyncs } from '@db';
import { log } from '@logger';
import { OFFLINE_MESSAGE, StockNotFound, isOnline } from './clients';
import type { FetchedClose, StockPricesClient } from './clients';
import { Coverage } from './core/coverage';
import { SyncTracker } from './core/sync-tracker';
import {
  DateField,
  ForeignIdField,
  ImportService,
  PositiveNumberField,
  addDays,
  errorDuplicate,
  errorFutureDate,
  errorNotFound,
} from './core';
import type {
  BatchDeleteResult,
  CreateInputOf,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  Issue,
  ListOptions,
  Result,
  Status,
  TableSelection,
} from './core';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';

export const CLOSE_DECIMALS = 6;

export const FIRST_CLOSE_REACH_DAYS = 10;

const TOTAL_GIVEN_SO_ROWS_ARE_NOT_COUNTED = 1;

const NO_MATCH_IDS = [-1];

const fields = (stocks: StockService) =>
  ({
    date: new DateField('date'),
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    close: new PositiveNumberField('close', CLOSE_DECIMALS),
  }) as const satisfies FieldsOf<StockPriceDto>;

type Fields = ReturnType<typeof fields>;

const EXPORT_COLUMNS = ['date', 'stock', 'close', 'currency', 'origin'] as const;

export type StockPriceSyncDto = InferSelectModel<typeof stockPriceSyncs>;
export type StockPriceSyncInsert = InferInsertModel<typeof stockPriceSyncs>;

export type StockPriceStatus = 'synced' | 'outdated' | 'missing' | 'unverified';

export type StockPriceSyncStatus = {
  syncing: boolean;
  stocks: {
    id: number;
    status: StockPriceStatus | null;
    syncing: boolean;
  }[];
};

export type StockPriceSyncResult = { inserted: number; failed: { stock: string; message: string }[] };

export type StockPriceChange = { stock_id: number; date: string };

export type PricedRecords = {
  earliestByStock(): Map<number, string>;
};

export type StockPriceDto = InferSelectModel<typeof stockPrices>;
export type StockPriceInsert = InferInsertModel<typeof stockPrices>;
export type StockPriceField = keyof StockPriceDto | 'stock' | 'currency';
export type StockPriceWithStock = StockPriceDto & { stock: string };
export type StockPriceListRow = StockPriceDto & { stock: string | null; currency: string | null };

type WithTicker<T> = T & { stock?: unknown };

export type StockPriceFilter = FilterDtoOf<Fields> & { stock?: string[]; origin?: Origin[] };

type BaseListOptions = ListOptions<FilterDtoOf<Fields>, StockPriceDto>;
export type StockPriceListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  origin?: Origin[];
  sortBy?: BaseListOptions['sortBy'] | 'stock';
};

const ORIGIN_NAMES: Record<Origin, string> = {
  manual: 'Entered',
  fetched: 'Fetched',
  imported: 'Imported',
  preloaded: 'Preloaded',
};

export class StockPriceService extends ImportService<StockPriceDto, StockPriceInsert, Fields> {
  protected fields: Fields;
  protected onDuplicate: DuplicatePolicy = 'overwrite';
  protected searchColumns: (keyof StockPriceDto)[] = ['date'];
  protected defaultSort: SortSpec<StockPriceDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'stock_id', order: 'asc' },
  ];

  private readonly tracker = new SyncTracker<number>();
  private readonly coverage: Coverage<number>;
  private readonly priceListeners: ((changes: StockPriceChange[]) => void)[] = [];
  private records: PricedRecords = { earliestByStock: () => new Map() };
  private databaseClosing = false;

  constructor(
    repository: Repository<StockPriceDto, StockPriceInsert>,
    syncs: Repository<StockPriceSyncDto, StockPriceSyncInsert>,
    private readonly stocks: StockService,
    private readonly client: StockPricesClient,
    now: () => Date,
  ) {
    super(repository, now);
    this.fields = fields(stocks);
    this.coverage = new Coverage<number>({
      ranges: (stock_id) => syncs.find({ stock_id }),
      insert: (stock_id, from, to) =>
        void syncs.insertNew([{ stock_id, synced_from: from, synced_to: to, origin: 'fetched' }]),
      delete: (ids) => void syncs.delete(ids),
    });
    stocks.onSymbolChanged((stockId) => this.refetch(stockId));
  }

  private refetch(stockId: number): void {
    this.forgetPrices(stockId, { origin: 'fetched' });
    this.syncIfNeeded();
  }

  private forgetPrices(stockId: number, only: { origin?: Origin } = {}): void {
    const { deleted } = this.repository.delete({ filter: { stock_id: stockId, ...only } });
    this.coverage.clear(stockId);
    this.notifyPrices(deleted);
  }

  stop(): void {
    this.databaseClosing = true;
  }

  resync(stockId: number): Status {
    if (!this.stocks.get(stockId)) return { ok: false, issues: [{ message: errorNotFound(stockId) }] };
    if (!isOnline()) return { ok: false, issues: [{ message: OFFLINE_MESSAGE }] };
    this.tracker.start([stockId]);
    try {
      this.forgetPrices(stockId);
    } catch (err) {
      this.tracker.end([stockId]);
      throw err;
    }
    void this.tracker
      .runAfter(() => this.runSync())
      .catch((err: unknown) => log.error(`Stock prices sync failed: ${String(err)}`))
      .finally(() => this.tracker.end([stockId]));
    return { ok: true };
  }

  setRecords(records: PricedRecords): void {
    this.records = records;
  }

  onPricesChanged(listener: (changes: StockPriceChange[]) => void): void {
    this.priceListeners.push(listener);
  }

  onSyncChanged(listener: () => void): void {
    this.tracker.onChanged(listener);
  }

  isSyncing(): boolean {
    return this.tracker.isSyncing();
  }

  syncStatus(): StockPriceSyncStatus {
    const yesterday = addDays(this.today(), -1);
    const earliest = this.records.earliestByStock();
    return {
      syncing: this.tracker.isSyncing(),
      stocks: this.stocks.choices().map((stock) => ({
        id: stock.id,
        status: this.statusOf(stock, earliest.get(stock.id), yesterday),
        syncing: this.tracker.isSyncing(stock.id),
      })),
    };
  }

  sync(): Promise<Result<StockPriceSyncResult>> {
    return this.tracker.run(() => this.runSync());
  }

  syncIfNeeded(): void {
    if (this.stocksToSync(addDays(this.today(), -1)).length === 0) return;
    void this.sync().catch((err: unknown) => log.error(`Stock prices sync failed: ${String(err)}`));
  }

  private statusOf(
    stock: { id: number; status: string },
    earliestRecord: string | undefined,
    yesterday: string,
  ): StockPriceStatus | null {
    if (earliestRecord === undefined) return null;
    if (stock.status === 'unverified') return 'unverified';
    const first = this.firstCloseDate(stock.id);
    if (first === null || first > addDays(earliestRecord, FIRST_CLOSE_REACH_DAYS)) return 'missing';
    return this.sourceCovers(stock.id, earliestRecord, yesterday) ? 'synced' : 'outdated';
  }

  private async runSync(): Promise<Result<StockPriceSyncResult>> {
    const triedSymbolAndFirstDay = new Set<string>();
    const syncing = new Set<number>();
    let inserted = 0;
    const failed: StockPriceSyncResult['failed'] = [];
    try {
      sync: for (;;) {
        if (this.databaseClosing) break;
        const yesterday = addDays(this.today(), -1);
        const need = (stock: { id: number; symbol: string; from: string }) =>
          `${stock.id}:${stock.symbol}:${stock.from}`;
        const stocks = this.stocksToSync(yesterday).filter((stock) => !triedSymbolAndFirstDay.has(need(stock)));
        if (stocks.length === 0) break;
        for (const stock of stocks) triedSymbolAndFirstDay.add(need(stock));
        const fresh = stocks.map((stock) => stock.id).filter((id) => !syncing.has(id));
        for (const id of fresh) syncing.add(id);
        this.tracker.start(fresh);
        for (const { id, ticker, symbol, from } of stocks) {
          try {
            for (const range of this.coverage.missing(id, from, yesterday)) {
              const { currency, closes } = await this.client.fetchCloses(symbol, range.from, range.to);
              if (this.databaseClosing) break sync;
              if (this.symbolChangedSince(id, symbol)) break;
              inserted += this.storeFetched(id, closes);
              this.coverage.add(id, range.from, range.to);
              this.stocks.setTradingCurrency(id, currency);
            }
          } catch (err) {
            if (this.databaseClosing) break sync;
            if (this.symbolChangedSince(id, symbol)) continue;
            if (err instanceof StockNotFound) this.stocks.markUnverified(id);
            failed.push({ stock: ticker, message: err instanceof Error ? err.message : String(err) });
          }
        }
      }
    } finally {
      this.tracker.end([...syncing]);
    }
    log.info(`Stock prices sync finished: ${inserted} rows inserted, ${failed.length} stocks failed`);
    return { ok: true, data: { inserted, failed } };
  }

  private stocksToSync(yesterday: string): { id: number; ticker: string; symbol: string; from: string }[] {
    const earliest = this.records.earliestByStock();
    return this.stocks
      .choices()
      .filter((stock) => stock.status === 'ok' && earliest.has(stock.id))
      .map((stock) => ({
        id: stock.id,
        ticker: stock.ticker,
        symbol: stock.sync_symbol ?? stock.ticker,
        from: earliest.get(stock.id) as string,
      }))
      .filter(({ id, from }) => from <= yesterday && !this.sourceCovers(id, from, yesterday));
  }

  private firstCloseDate(stockId: number): string | null {
    const [row] = this.repository.list(
      { filter: { stock_id: stockId }, sort: [{ column: 'date', order: 'asc' }], page: 1, size: 1 },
      TOTAL_GIVEN_SO_ROWS_ARE_NOT_COUNTED,
    ).items;
    return row?.date ?? null;
  }

  private symbolChangedSince(stockId: number, fetchedSymbol: string): boolean {
    const stock = this.stocks.get(stockId);
    const currentSymbol = stock ? (stock.sync_symbol ?? stock.ticker) : undefined;
    return currentSymbol !== fetchedSymbol;
  }

  private sourceCovers(stockId: number, from: string, to: string): boolean {
    return from > to || this.coverage.covers(stockId, from, to);
  }

  private storeFetched(stockId: number, closes: FetchedClose[]): number {
    const rows = closes.map(({ date, close }) => ({ stock_id: stockId, date, close, origin: 'fetched' as const }));
    const inserted = this.repository.insertNew(rows);
    this.notifyPrices(inserted);
    return inserted.length;
  }

  private notifyPrices(rows: StockPriceDto[]): void {
    if (rows.length === 0) return;
    const changes = rows
      .map(({ stock_id, date }) => ({ stock_id, date }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.stock_id - b.stock_id));
    for (const listener of this.priceListeners) listener(changes);
  }

  protected override afterWrite(rows: StockPriceDto[]): void {
    this.notifyPrices(rows);
  }

  protected override afterDelete(rows: StockPriceDto[]): void {
    for (const row of rows) this.coverage.forget(row.stock_id, row.date);
    this.notifyPrices(rows);
  }

  override get(id: number): StockPriceWithStock | null {
    const price = super.get(id);
    return price && this.withTicker(price);
  }

  override create(input: WithTicker<Partial<CreateInputOf<Fields>>>): Result<StockPriceWithStock> {
    const noStockGiven = input.stock === undefined && input.stock_id === undefined;
    const emptyTickerFailsAsStockRequired = noStockGiven ? { ...input, stock: '' } : input;
    return this.stocks.withStock(emptyTickerFailsAsStockRequired, (resolved) => {
      const res = super.create(resolved);
      if (res.ok || res.issues[0]?.message !== errorDuplicate) return this.tickerOf(res);
      const row = this.createSchema.parse(resolved) as Pick<StockPriceDto, 'date' | 'stock_id' | 'close'>;
      const [stored] = this.repository.find({ date: row.date, stock_id: row.stock_id });
      return this.tickerOf(super.update(stored.id, { close: row.close }));
    });
  }

  override update(id: number, patch: WithTicker<Partial<CreateInputOf<Fields>>>): Result<StockPriceWithStock> {
    return this.stocks.withStock(patch, (resolved) => this.tickerOf(super.update(id, resolved)));
  }

  override list(options: StockPriceListOptions = {}): ListResult<StockPriceListRow> {
    const result = super.list(options as BaseListOptions);
    return { ...result, items: this.withCurrency(result.items) };
  }

  override batchDelete(
    selection: number[] | (StockPriceListOptions & { excludeIds?: number[] }),
  ): Result<BatchDeleteResult<StockPriceDto>> {
    return super.batchDelete(selection as TableSelection<FilterDtoOf<Fields>, StockPriceDto>);
  }

  override export(
    selection: number[] | (StockPriceListOptions & { excludeIds?: number[] }),
    columns: StockPriceField[],
  ): Result<string[][]> {
    return super.export(
      selection as TableSelection<FilterDtoOf<Fields>, StockPriceDto>,
      columns as (keyof StockPriceDto)[],
    );
  }

  options(column: string): string[] {
    if (column !== 'stock') return [];
    const used = new Set(this.repository.distinct(['stock_id']).map((row) => row.stock_id));
    return this.stocks
      .choices()
      .filter((stock) => used.has(stock.id))
      .map((stock) => stock.ticker);
  }

  protected override exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }

  protected override exportRows(selection: TableSelection<FilterDtoOf<Fields>, StockPriceDto>): object[] {
    return this.withCurrency(super.exportRows(selection) as StockPriceDto[]);
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column !== 'origin') return super.formatField(column);
    return (row) => ORIGIN_NAMES[row.origin as Origin];
  }

  protected override get batchFields(): string[] {
    return [];
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = this.stocks.tickerIssues(row.stock_id);
    const { date } = row;
    if (typeof date === 'string' && date > this.today()) issues.push({ field: 'date', message: errorFutureDate(date) });
    return issues;
  }

  protected override toRepoFilter(filter: StockPriceFilter): FilterOptions<StockPriceDto> {
    const options = super.toRepoFilter(filter);
    const oneOf = [...(options.oneOf ?? [])];
    const tickers = (filter?.stock ?? []).filter((ticker) => typeof ticker === 'string' && ticker.trim());
    if (tickers.length > 0) {
      const ids = this.stocks.idsOf(tickers);
      oneOf.push({ column: 'stock_id' as const, values: ids.length > 0 ? ids : NO_MATCH_IDS });
    }
    const sources = (filter?.origin ?? []).filter((o): o is Origin => origins.includes(o));
    if (sources.length > 0) oneOf.push({ column: 'origin' as const, values: sources });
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

  protected override toRepoSort(
    sortBy?: keyof StockPriceDto | 'stock',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<StockPriceDto>[] {
    const sort = super.toRepoSort(sortBy === 'stock' ? 'stock_id' : sortBy, sortOrder);
    const tickerOrder = this.stocks.choices().map((stock) => stock.id);
    return sort.map((spec) => (spec.column === 'stock_id' ? { ...spec, rank: tickerOrder } : spec));
  }

  private withCurrency<R extends { stock_id: number }>(rows: R[]): (R & { currency: string | null })[] {
    const currencies = new Map(this.stocks.choices().map((stock) => [stock.id, stock.currency]));
    return rows.map((row) => ({ ...row, currency: currencies.get(row.stock_id) ?? null }));
  }

  private withTicker(price: StockPriceDto): StockPriceWithStock {
    return { ...price, stock: this.stocks.get(price.stock_id)?.ticker ?? '' };
  }

  private tickerOf(result: Result<StockPriceDto>): Result<StockPriceWithStock> {
    return result.ok ? { ok: true, data: this.withTicker(result.data) } : result;
  }
}
