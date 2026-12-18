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

/** Decimals a close is stored with. */
export const CLOSE_DECIMALS = 6;

/** Days the first close of a stock may follow the day it is used for: weekends and exchange holidays. */
export const FIRST_CLOSE_REACH_DAYS = 10;

const fields = (stocks: StockService) =>
  ({
    date: new DateField('date'),
    // A price is written with the ticker of its stock; a ticker no stock has adds the stock.
    stock_id: new ForeignIdField('stock_id', stocks, STOCK_LABEL).autoCreate(),
    close: new PositiveNumberField('close', CLOSE_DECIMALS),
  }) as const satisfies FieldsOf<StockPriceDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts, in table order. */
const EXPORT_COLUMNS = ['date', 'stock', 'close', 'currency', 'origin'] as const;

export type StockPriceSyncDto = InferSelectModel<typeof stockPriceSyncs>;
export type StockPriceSyncInsert = InferInsertModel<typeof stockPriceSyncs>;

/**
 * Whether a stock has every price it needs, has prices with days not asked for, has none or none for its first
 * records, or is not known to the source.
 */
export type StockPriceStatus = 'synced' | 'outdated' | 'missing' | 'unverified';

/** Sync state of every stock, and whether any prices are being downloaded. */
export type StockPriceSyncStatus = {
  /** True while any prices are being downloaded. */
  syncing: boolean;
  /** Every stock, A→Z by ticker. */
  stocks: {
    id: number;
    /** null for a stock without investments: it needs no prices. */
    status: StockPriceStatus | null;
    /** True while prices of this stock are being downloaded. */
    syncing: boolean;
  }[];
};

/** Outcome of `sync`: prices stored, and stocks whose fetch failed. */
export type StockPriceSyncResult = { inserted: number; failed: { stock: string; message: string }[] };

/** A stock and a day whose price was written or deleted. */
export type StockPriceChange = { stock_id: number; date: string };

/** The records that decide which stocks need prices, and from which day. */
export type PricedRecords = {
  /** The earliest date of the records of every stock that has any, by stock id. */
  earliestByStock(): Map<number, string>;
};

export type StockPriceDto = InferSelectModel<typeof stockPrices>;
export type StockPriceInsert = InferInsertModel<typeof stockPrices>;
/** A column of a price; `stock` is the ticker of its stock and `currency` its trading currency. */
export type StockPriceField = keyof StockPriceDto | 'stock' | 'currency';
/** A price with the ticker of its stock. */
export type StockPriceWithStock = StockPriceDto & { stock: string };
/** A row of the list: a price with the ticker and the trading currency of its stock. */
export type StockPriceListRow = StockPriceDto & { stock: string | null; currency: string | null };

/** What a price is written with: the stock is its id, or its ticker as typed, which adds the stock when new. */
type WithTicker<T> = T & { stock?: unknown };

/** The filter of the list: the fields' filters, the tickers of the stocks to keep, and the sources to keep. */
export type StockPriceFilter = FilterDtoOf<Fields> & { stock?: string[]; origin?: Origin[] };

type BaseListOptions = ListOptions<FilterDtoOf<Fields>, StockPriceDto>;
/** What `list` takes: also the tickers and the sources to keep, and `stock` as a sort column. */
export type StockPriceListOptions = Omit<BaseListOptions, 'sortBy'> & {
  stock?: string[];
  origin?: Origin[];
  sortBy?: BaseListOptions['sortBy'] | 'stock';
};

/** The source of a price as an exported file names it, like the Stock Prices page. */
const ORIGIN_NAMES: Record<Origin, string> = {
  manual: 'Entered',
  fetched: 'Fetched',
  imported: 'Imported',
  preloaded: 'Preloaded',
};

/** The daily closes of the stocks, entered, imported, or fetched from the online source. */
export class StockPriceService extends ImportService<StockPriceDto, StockPriceInsert, Fields> {
  protected fields: Fields;
  protected onDuplicate: DuplicatePolicy = 'overwrite';
  protected searchColumns: (keyof StockPriceDto)[] = ['date'];
  protected defaultSort: SortSpec<StockPriceDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'stock_id', order: 'asc' },
  ];

  /** The sync in progress and the stocks being downloaded, by id. */
  private readonly tracker = new SyncTracker<number>();
  /** Days the source was asked for, per stock id. */
  private readonly coverage: Coverage<number>;
  /** Called after every write or delete of prices. */
  private readonly priceListeners: ((changes: StockPriceChange[]) => void)[] = [];
  /** The records whose stocks need prices; none until `setRecords`. */
  private records: PricedRecords = { earliestByStock: () => new Map() };
  /** Set once the database of the service is closed: a download that ends after it writes nothing. */
  private stopped = false;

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

  /**
   * Makes a stock whose source symbol changed be fetched anew: its fetched prices are deleted, its asked days are
   * forgotten, and a sync starts in the background. Prices of any other origin are kept.
   * @param stockId - the stock.
   */
  private refetch(stockId: number): void {
    this.forgetPrices(stockId, { origin: 'fetched' });
    this.syncIfNeeded();
  }

  /**
   * Deletes stored prices of a stock, forgets the days asked for, and tells the price listeners the deleted days.
   * @param stockId - the stock.
   * @param only - the source of the prices to delete; left out, every price.
   */
  private forgetPrices(stockId: number, only: { origin?: Origin } = {}): void {
    const { deleted } = this.repository.delete({ filter: { stock_id: stockId, ...only } });
    this.coverage.clear(stockId);
    this.notifyPrices(deleted);
  }

  /**
   * Deletes every stored price of a stock, whatever its source, forgets the days asked for, and starts a sync in the
   * background.
   * @param stockId - the stock.
   */
  /**
   * Stops the downloads before the database of the service is closed, as a switch to another database does: a sync
   * that is waiting for a download ends without reading or writing the database, and none starts again.
   */
  stop(): void {
    this.stopped = true;
  }

  resync(stockId: number): Status {
    if (!this.stocks.get(stockId)) return { ok: false, issues: [{ message: errorNotFound(stockId) }] };
    if (!isOnline()) return { ok: false, issues: [{ message: OFFLINE_MESSAGE }] };
    // Syncing from here on, so the deleted and the fetched prices are announced together when the download ends.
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

  /**
   * Sets the records whose stocks need prices from their earliest date on.
   * @param records - the investments.
   */
  setRecords(records: PricedRecords): void {
    this.records = records;
  }

  /**
   * Registers a listener called after every write or delete of prices: by hand, by an import, and by a sync.
   * @param listener - called with the stocks and days written or deleted; never with an empty list.
   */
  onPricesChanged(listener: (changes: StockPriceChange[]) => void): void {
    this.priceListeners.push(listener);
  }

  /**
   * Registers a listener called whenever a download starts or ends, that is when the set of syncing stocks changes.
   * @param listener - called with no arguments; reads `syncStatus` itself.
   */
  onSyncChanged(listener: () => void): void {
    this.tracker.onChanged(listener);
  }

  /**
   * Whether any prices are being downloaded; cheaper than `syncStatus` for callers that only need this.
   * @returns true while a download runs.
   */
  isSyncing(): boolean {
    return this.tracker.isSyncing();
  }

  /**
   * Sync state of every stock. A stock with records is, the first that applies: `unverified` when the source does not
   * know its ticker, `missing` without a price or with a first price more than `FIRST_CLOSE_REACH_DAYS` days after its
   * earliest record, `synced` when the source was asked for every day from its earliest record to yesterday, otherwise
   * `outdated`.
   * @returns the overall syncing flag and one entry per stock.
   */
  syncStatus(): StockPriceSyncStatus {
    const yesterday = addDays(this.today(), -1);
    const earliest = this.records.earliestByStock();
    const status = (stock: { id: number; status: string }): StockPriceStatus | null => {
      const from = earliest.get(stock.id);
      if (from === undefined) return null;
      if (stock.status === 'unverified') return 'unverified';
      const first = this.firstCloseDate(stock.id);
      if (first === null || first > addDays(from, FIRST_CLOSE_REACH_DAYS)) return 'missing';
      return this.asked(stock.id, from, yesterday) ? 'synced' : 'outdated';
    };
    return {
      syncing: this.tracker.isSyncing(),
      stocks: this.stocks
        .choices()
        .map((stock) => ({ id: stock.id, status: status(stock), syncing: this.tracker.isSyncing(stock.id) })),
    };
  }

  /**
   * Fetches, for every verified stock with records, the days from its earliest record to yesterday that the source
   * was not asked for yet, and stores the closes of the days without a price. Stored prices are never changed.
   * A call while a sync is running returns that sync's result instead of starting another.
   * @returns prices stored and stocks that failed, each with its error message.
   */
  sync(): Promise<Result<StockPriceSyncResult>> {
    return this.tracker.run(() => this.runSync());
  }

  /**
   * Starts a sync in the background when a verified stock with records lacks days; for writes of the records and a
   * change of a symbol.
   */
  syncIfNeeded(): void {
    if (this.stocksToSync(addDays(this.today(), -1)).length === 0) return;
    void this.sync().catch((err: unknown) => log.error(`Stock prices sync failed: ${String(err)}`));
  }

  /**
   * Body of `sync`; at most one runs at a time. After each pass the stocks are listed again, so stocks that got
   * records or a new symbol meanwhile are fetched by the same sync; a stock is tried once per sync for a symbol and the
   * first day it needs.
   * @returns see `sync`.
   */
  private async runSync(): Promise<Result<StockPriceSyncResult>> {
    // A stock is tried once per symbol for the first day it needs; an earlier record or a new symbol written meanwhile
    // is a new need.
    const tried = new Set<string>();
    const syncing = new Set<number>();
    let inserted = 0;
    const failed: StockPriceSyncResult['failed'] = [];
    try {
      sync: for (;;) {
        if (this.stopped) break;
        const yesterday = addDays(this.today(), -1);
        const key = (stock: { id: number; symbol: string; from: string }) =>
          `${stock.id}:${stock.symbol}:${stock.from}`;
        const stocks = this.stocksToSync(yesterday).filter((stock) => !tried.has(key(stock)));
        if (stocks.length === 0) break;
        for (const stock of stocks) tried.add(key(stock));
        const fresh = stocks.map((stock) => stock.id).filter((id) => !syncing.has(id));
        for (const id of fresh) syncing.add(id);
        this.tracker.start(fresh);
        for (const { id, ticker, symbol, from } of stocks) {
          try {
            for (const range of this.coverage.missing(id, from, yesterday)) {
              const { currency, closes } = await this.client.fetchCloses(symbol, range.from, range.to);
              if (this.stopped) break sync;
              // The symbol changed meanwhile: these closes are of the old one, and the next pass fetches the new one.
              if (this.symbolOf(id) !== symbol) break;
              inserted += this.storeFetched(id, closes);
              this.coverage.add(id, range.from, range.to);
              this.stocks.setTradingCurrency(id, currency);
            }
          } catch (err) {
            if (this.stopped) break sync;
            // The symbol changed meanwhile: the failure is of the old one, and the next pass fetches the new one.
            if (this.symbolOf(id) !== symbol) continue;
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

  /**
   * Verified stocks with records that have days up to yesterday the source was not asked for.
   * @param yesterday - last day of the period.
   * @returns the stocks A→Z by ticker, each with the symbol the source knows it by and the first day it needs.
   */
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
      .filter(({ id, from }) => from <= yesterday && !this.asked(id, from, yesterday));
  }

  /** The day of the earliest stored price of a stock; null without a price. */
  private firstCloseDate(stockId: number): string | null {
    const [row] = this.repository.list(
      { filter: { stock_id: stockId }, sort: [{ column: 'date', order: 'asc' }], page: 1, size: 1 },
      // Only the first row is needed: the rows are not counted.
      1,
    ).items;
    return row?.date ?? null;
  }

  /** The symbol the source knows a stock by now; undefined for a deleted stock. */
  private symbolOf(stockId: number): string | undefined {
    const stock = this.stocks.get(stockId);
    return stock ? (stock.sync_symbol ?? stock.ticker) : undefined;
  }

  /** Whether the source was asked for every day of a stock from `from` to `to`; true for no days. */
  private asked(stockId: number, from: string, to: string): boolean {
    return from > to || this.coverage.covers(stockId, from, to);
  }

  /**
   * Inserts fetched closes of the days that have no price yet, with `origin = 'fetched'`.
   * @param stockId - the stock.
   * @param closes - closes from the online source.
   * @returns number of prices inserted.
   */
  private storeFetched(stockId: number, closes: FetchedClose[]): number {
    const rows = closes.map(({ date, close }) => ({ stock_id: stockId, date, close, origin: 'fetched' as const }));
    const inserted = this.repository.insertNew(rows);
    this.notifyPrices(inserted);
    return inserted.length;
  }

  /** Tells the price listeners which stocks and days changed, in date order. */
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

  /** A deleted price is asked for again by the next sync. */
  protected override afterDelete(rows: StockPriceDto[]): void {
    for (const row of rows) this.coverage.forget(row.stock_id, row.date);
    this.notifyPrices(rows);
  }

  /** A price with the ticker of its stock. */
  override get(id: number): StockPriceWithStock | null {
    const price = super.get(id);
    return price && this.withTicker(price);
  }

  /**
   * Adds a price entered by hand; the stock is named by its ticker, and a ticker no stock has adds the stock. A price
   * already stored for the stock and day is replaced.
   */
  override create(input: WithTicker<Partial<CreateInputOf<Fields>>>): Result<StockPriceWithStock> {
    // A price without a stock is answered as one with an empty ticker: "Stock is required".
    const named = input.stock === undefined && input.stock_id === undefined ? { ...input, stock: '' } : input;
    return this.stocks.withStock(named, (resolved) => {
      const res = super.create(resolved);
      if (res.ok || res.issues[0]?.message !== errorDuplicate) return this.tickerOf(res);
      const row = this.createSchema.parse(resolved) as Pick<StockPriceDto, 'date' | 'stock_id' | 'close'>;
      const [stored] = this.repository.find({ date: row.date, stock_id: row.stock_id });
      return this.tickerOf(super.update(stored.id, { close: row.close }));
    });
  }

  /** The stock is named by its ticker; a ticker no stock has adds the stock. */
  override update(id: number, patch: WithTicker<Partial<CreateInputOf<Fields>>>): Result<StockPriceWithStock> {
    return this.stocks.withStock(patch, (resolved) => this.tickerOf(super.update(id, resolved)));
  }

  /**
   * Lists prices, each with the ticker and the trading currency of its stock; `stock` keeps the prices of the stocks
   * with those tickers, and `origin` the prices of those sources.
   */
  override list(options: StockPriceListOptions = {}): ListResult<StockPriceListRow> {
    const result = super.list(options as BaseListOptions);
    return { ...result, items: this.withCurrency(result.items) };
  }

  /** Deletes the selected prices; the selection may name the tickers and the sources to keep. */
  override batchDelete(
    selection: number[] | (StockPriceListOptions & { excludeIds?: number[] }),
  ): Result<BatchDeleteResult<StockPriceDto>> {
    return super.batchDelete(selection as TableSelection<FilterDtoOf<Fields>, StockPriceDto>);
  }

  /**
   * Exports the selected prices; the selection may name the tickers and the sources to keep, and the columns may name
   * `stock`, the ticker, and `currency`, the trading currency of the stock.
   */
  override export(
    selection: number[] | (StockPriceListOptions & { excludeIds?: number[] }),
    columns: StockPriceField[],
  ): Result<string[][]> {
    return super.export(
      selection as TableSelection<FilterDtoOf<Fields>, StockPriceDto>,
      columns as (keyof StockPriceDto)[],
    );
  }

  /**
   * Distinct values of an option column over every price.
   * @param column - `stock`: the tickers of the stocks of the prices, A→Z.
   * @returns the values, each once; empty for any other column.
   */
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

  /** The exported rows also have the trading currency of their stock. */
  protected override exportRows(selection: TableSelection<FilterDtoOf<Fields>, StockPriceDto>): object[] {
    return this.withCurrency(super.exportRows(selection) as StockPriceDto[]);
  }

  /** Formats one export column: `origin` by its name, every other column as the base does. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (column !== 'origin') return super.formatField(column);
    return (row) => ORIGIN_NAMES[row.origin as Origin];
  }

  /** Not supported for prices: one close on many stocks and days is never meaningful. */
  protected override get batchFields(): string[] {
    return [];
  }

  /** A price is of a day up to today, for a stock whose ticker has the format. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = this.stocks.tickerIssues(row.stock_id);
    const { date } = row;
    if (typeof date === 'string' && date > this.today()) issues.push({ field: 'date', message: errorFutureDate(date) });
    return issues;
  }

  /**
   * The `stock` filter keeps the prices of the stocks with those tickers, `origin` the prices of those sources, and
   * search also finds a price by the ticker of its stock.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: StockPriceFilter): FilterOptions<StockPriceDto> {
    const options = super.toRepoFilter(filter);
    const oneOf = [...(options.oneOf ?? [])];
    const tickers = (filter?.stock ?? []).filter((ticker) => typeof ticker === 'string' && ticker.trim());
    if (tickers.length > 0) {
      const ids = this.stocks.idsOf(tickers);
      // No stock has any of the tickers: no price matches.
      oneOf.push({ column: 'stock_id' as const, values: ids.length > 0 ? ids : [-1] });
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
      // No price matches: no id does.
      oneOf.push({ column: 'id' as const, values: found.length > 0 ? [...new Set(found.map((row) => row.id))] : [-1] });
    }
    return { ...options, search: undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
  }

  /** Sorting by the stock orders prices by its ticker. */
  protected override toRepoSort(
    sortBy?: keyof StockPriceDto | 'stock',
    sortOrder?: 'asc' | 'desc',
  ): SortSpec<StockPriceDto>[] {
    const sort = super.toRepoSort(sortBy === 'stock' ? 'stock_id' : sortBy, sortOrder);
    const rank = this.stocks.choices().map((stock) => stock.id);
    return sort.map((spec) => (spec.column === 'stock_id' ? { ...spec, rank } : spec));
  }

  /** Adds the trading currency of its stock to every row. */
  private withCurrency<R extends { stock_id: number }>(rows: R[]): (R & { currency: string | null })[] {
    const currencies = new Map(this.stocks.choices().map((stock) => [stock.id, stock.currency]));
    return rows.map((row) => ({ ...row, currency: currencies.get(row.stock_id) ?? null }));
  }

  /** Adds the ticker of its stock to a price. */
  private withTicker(price: StockPriceDto): StockPriceWithStock {
    return { ...price, stock: this.stocks.get(price.stock_id)?.ticker ?? '' };
  }

  /** Adds the ticker of its stock to a written price. */
  private tickerOf(result: Result<StockPriceDto>): Result<StockPriceWithStock> {
    return result.ok ? { ok: true, data: this.withTicker(result.data) } : result;
  }
}
