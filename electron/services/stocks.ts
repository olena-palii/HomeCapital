import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { Repository, SortSpec, stocks } from '@db';
import { assetClasses } from '@db';
import {
  CurrencyCodeField,
  EnumField,
  ImportService,
  TickerField,
  descriptionField,
  errorReferenced,
  zodIssues,
} from './core';
import type { FieldsOf, Issue, Result } from './core';
import type { CurrencyService } from './currencies';

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

const fields = (currencyCodes: readonly string[]) =>
  ({
    ticker: new TickerField('ticker').unique(),
    asset_class: new EnumField('asset_class', assetClasses).nullable(),
    currency: new CurrencyCodeField('currency', currencyCodes).nullable(),
    description: descriptionField(),
    sync_symbol: new TickerField('sync_symbol').nullable(),
  }) as const satisfies FieldsOf<Omit<StockDto, 'status'>>;

type Fields = ReturnType<typeof fields>;

export type StockDto = InferSelectModel<typeof stocks>;
export type StockInsert = InferInsertModel<typeof stocks>;
export type StockField = keyof StockDto;

/** Key under which stocks give the label records show and import: the ticker. */
export const STOCK_LABEL = 'ticker';

/** The ticker of a stock as typed in a record. */
const stockTicker = new TickerField('stock');

/** Stocks the records name, by ticker, with their asset class. Records that name a new ticker add its stock. */
export class StockService extends ImportService<StockDto, StockInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: StockField[] = ['ticker'];
  protected defaultSort: SortSpec<StockDto>[] = [{ column: 'ticker', order: 'asc' }];
  /** Called after an update changed the symbol the prices source knows a stock by. */
  private readonly symbolListeners: ((stockId: number) => void)[] = [];

  constructor(repository: Repository<StockDto, StockInsert>, currencies: CurrencyService, now?: () => Date) {
    super(repository, now);
    this.fields = fields(currencies.list({ size: ALL }).items.map((c) => c.code));
  }

  /**
   * Under `ticker`, two tickers are the same ignoring case and spaces. Any other field as the field compares it.
   * @param key - field key.
   * @param value - a value of that field.
   */
  override matchKey(key: string, value: unknown): unknown {
    if (key === STOCK_LABEL) return typeof value === 'string' ? value.trim().toUpperCase() : value;
    return super.matchKey(key, value);
  }

  /**
   * The stock of a ticker.
   * @param ticker - the ticker, compared ignoring case and spaces.
   * @returns the stock, or null when none has it.
   */
  findByTicker(ticker: string): StockDto | null {
    return this.repository.find({ ticker: this.matchKey(STOCK_LABEL, ticker) as string })[0] ?? null;
  }

  /**
   * Every stock, for fields that pick one.
   * @returns the stocks A→Z by ticker.
   */
  choices(): StockDto[] {
    return this.repository.export({ selection: {}, sort: this.toRepoSort() });
  }

  /**
   * Runs a write of a record with the stock a typed ticker names: found, or added when new; an added stock is removed
   * again when the write fails.
   * @param input - the values to write; `stock` is a ticker, as typed.
   * @param write - the write, given the values with `stock_id` in place of `stock`.
   * @returns the result of the write, or the issues of the ticker under the field `stock`.
   */
  withStock<T, R>(input: T & { stock?: unknown }, write: (resolved: T) => Result<R>): Result<R> {
    const { stock, ...rest } = input;
    if (stock === undefined) return write(rest as T);
    const parsed = stockTicker.schema.safeParse(stock);
    if (!parsed.success)
      return { ok: false, issues: zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'stock' })) };
    const ticker = parsed.data as string;
    const stored = this.findByTicker(ticker);
    const added = stored ? undefined : this.createImported({ ticker });
    if (added && !added.ok)
      return { ok: false, issues: added.issues.map(({ message }) => ({ field: 'stock', message })) };
    const id = stored?.id ?? (added as { data: { id: number } }).data.id;
    const result = write({ ...rest, stock_id: id } as T);
    if (!result.ok && added) this.delete(id);
    return result;
  }

  /**
   * Checks the format of the ticker a record names.
   * @param stock - the id of a stock, or the ticker as written; an unknown ticker adds a stock.
   * @returns the issues of a ticker that is not in the format, under the field `stock`.
   */
  tickerIssues(stock: unknown): Issue[] {
    if (typeof stock !== 'string') return [];
    const parsed = stockTicker.schema.safeParse(stock);
    return parsed.success ? [] : zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'stock' }));
  }

  /**
   * The ids of the stocks of the given tickers.
   * @param tickers - tickers, compared ignoring case and spaces; blank ones are left out.
   * @returns the ids of the stocks found.
   */
  idsOf(tickers: unknown[]): number[] {
    return tickers
      .filter((ticker): ticker is string => typeof ticker === 'string' && ticker.trim() !== '')
      .map((ticker) => this.findByTicker(ticker)?.id)
      .filter((id) => id !== undefined);
  }

  /**
   * The ids of the stocks whose ticker contains a search term.
   * @param term - the term, compared ignoring case.
   */
  idsMatching(term: string): number[] {
    const upper = term.toUpperCase();
    return this.choices()
      .filter((stock) => stock.ticker.includes(upper))
      .map((stock) => stock.id);
  }

  /**
   * Registers a listener called after an update changed the symbol the prices source knows a stock by: the sync
   * symbol, or the ticker of a stock without one.
   * @param listener - called with the id of the stock.
   */
  onSymbolChanged(listener: (stockId: number) => void): void {
    this.symbolListeners.push(listener);
  }

  /**
   * A stock whose ticker or sync symbol changes is verified again: the prices source is asked for the new symbol.
   * A change of the symbol the source knows the stock by is told to the symbol listeners.
   */
  override update(id: number, patch: Parameters<ImportService<StockDto, StockInsert, Fields>['update']>[1]) {
    const before = this.get(id);
    const result = super.update(id, patch);
    if (!result.ok || !before) return result;
    const { ticker, sync_symbol } = result.data;
    if (ticker === before.ticker && sync_symbol === before.sync_symbol) return result;
    const verified =
      before.status === 'unverified' ? this.repository.update([id], { status: 'ok' }).updated[0] : undefined;
    if ((sync_symbol ?? ticker) !== (before.sync_symbol ?? before.ticker))
      for (const listener of this.symbolListeners) listener(id);
    return { ok: true as const, data: verified ?? result.data };
  }

  /**
   * Marks a stock as not known to the prices source.
   * @param id - the stock.
   */
  markUnverified(id: number): void {
    this.repository.update([id], { status: 'unverified' });
  }

  /**
   * Sets the trading currency of a stock that has none.
   * @param id - the stock.
   * @param code - the currency the prices source reports; one the app does not support is not set.
   */
  setTradingCurrency(id: number, code: string): void {
    if (this.get(id)?.currency !== null) return;
    if (!this.fields.currency.schema.safeParse(code).success) return;
    this.repository.update([id], { currency: code });
  }

  /** The status is set by the app and means nothing in a file. */
  protected override exportColumns(): string[] {
    return super.exportColumns().filter((column) => column !== 'status');
  }

  /** Only the asset class is changed in bulk. */
  protected override get batchFields(): string[] {
    return ['asset_class'];
  }

  /** A stock that records point at is kept, with one reason for every table of records. */
  protected override referencedMessage(): string {
    return errorReferenced('stocks', 'records');
  }
}
