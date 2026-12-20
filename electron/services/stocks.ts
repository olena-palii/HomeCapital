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

const PAGE_SIZE_ALL = Number.MAX_SAFE_INTEGER;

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

export const STOCK_LABEL = 'ticker';

const typedStockTicker = new TickerField('stock');

const SET_BY_APP: StockField = 'status';

function sourceSymbolOf(stock: Pick<StockDto, 'ticker' | 'sync_symbol'>): string {
  return stock.sync_symbol ?? stock.ticker;
}

export class StockService extends ImportService<StockDto, StockInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: StockField[] = ['ticker'];
  protected defaultSort: SortSpec<StockDto>[] = [{ column: 'ticker', order: 'asc' }];
  private readonly symbolListeners: ((stockId: number) => void)[] = [];

  constructor(repository: Repository<StockDto, StockInsert>, currencies: CurrencyService, now?: () => Date) {
    super(repository, now);
    this.fields = fields(currencies.list({ size: PAGE_SIZE_ALL }).items.map((c) => c.code));
  }

  override matchKey(key: string, value: unknown): unknown {
    if (key === STOCK_LABEL) return typeof value === 'string' ? value.trim().toUpperCase() : value;
    return super.matchKey(key, value);
  }

  findByTicker(ticker: string): StockDto | null {
    return this.repository.find({ ticker: this.matchKey(STOCK_LABEL, ticker) as string })[0] ?? null;
  }

  choices(): StockDto[] {
    return this.repository.export({ selection: {}, sort: this.toRepoSort() });
  }

  withStock<T, R>(input: T & { stock?: unknown }, write: (resolved: T) => Result<R>): Result<R> {
    const { stock, ...rest } = input;
    if (stock === undefined) return write(rest as T);
    const parsed = typedStockTicker.schema.safeParse(stock);
    if (!parsed.success)
      return { ok: false, issues: zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'stock' })) };
    const ticker = parsed.data as string;
    const stored = this.findByTicker(ticker);
    const addedForThisWrite = stored ? undefined : this.createImported({ ticker });
    if (addedForThisWrite && !addedForThisWrite.ok)
      return { ok: false, issues: addedForThisWrite.issues.map(({ message }) => ({ field: 'stock', message })) };
    const id = stored?.id ?? (addedForThisWrite as { data: { id: number } }).data.id;
    const result = write({ ...rest, stock_id: id } as T);
    if (!result.ok && addedForThisWrite) this.delete(id);
    return result;
  }

  tickerIssues(stock: unknown): Issue[] {
    if (typeof stock !== 'string') return [];
    const parsed = typedStockTicker.schema.safeParse(stock);
    return parsed.success ? [] : zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'stock' }));
  }

  idsOf(tickers: unknown[]): number[] {
    return tickers
      .filter((ticker): ticker is string => typeof ticker === 'string' && ticker.trim() !== '')
      .map((ticker) => this.findByTicker(ticker)?.id)
      .filter((id) => id !== undefined);
  }

  idsMatching(term: string): number[] {
    const upper = term.toUpperCase();
    return this.choices()
      .filter((stock) => stock.ticker.includes(upper))
      .map((stock) => stock.id);
  }

  onSymbolChanged(listener: (stockId: number) => void): void {
    this.symbolListeners.push(listener);
  }

  override update(id: number, patch: Parameters<ImportService<StockDto, StockInsert, Fields>['update']>[1]) {
    const before = this.get(id);
    const result = super.update(id, patch);
    if (!result.ok || !before) return result;
    const { ticker, sync_symbol } = result.data;
    if (ticker === before.ticker && sync_symbol === before.sync_symbol) return result;
    const verified =
      before.status === 'unverified' ? this.repository.update([id], { status: 'ok' }).updated[0] : undefined;
    if (sourceSymbolOf(result.data) !== sourceSymbolOf(before))
      for (const listener of this.symbolListeners) listener(id);
    return { ok: true as const, data: verified ?? result.data };
  }

  markUnverified(id: number): void {
    this.repository.update([id], { status: 'unverified' });
  }

  setTradingCurrency(id: number, code: string): void {
    if (this.get(id)?.currency !== null) return;
    if (!this.fields.currency.schema.safeParse(code).success) return;
    this.repository.update([id], { currency: code });
  }

  protected override exportColumns(): string[] {
    return super.exportColumns().filter((column) => column !== SET_BY_APP);
  }

  protected override get batchFields(): string[] {
    return ['asset_class'];
  }

  protected override referencedMessage(): string {
    return errorReferenced('stocks', 'records');
  }
}
