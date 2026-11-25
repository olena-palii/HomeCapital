import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { Repository, SortSpec, stocks } from '@db';
import { assetClasses } from '@db';
import { CurrencyCodeField, EnumField, ImportService, TickerField, descriptionField, errorReferenced } from './core';
import type { FieldsOf } from './core';
import type { CurrencyService } from './currencies';

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

const fields = (currencyCodes: readonly string[]) =>
  ({
    ticker: new TickerField('ticker').unique(),
    asset_class: new EnumField('asset_class', assetClasses).nullable(),
    currency: new CurrencyCodeField('currency', currencyCodes).nullable(),
    description: descriptionField(),
  }) as const satisfies FieldsOf<StockDto>;

type Fields = ReturnType<typeof fields>;

export type StockDto = InferSelectModel<typeof stocks>;
export type StockInsert = InferInsertModel<typeof stocks>;
export type StockField = keyof StockDto;

/** Key under which stocks give the label records show and import: the ticker. */
export const STOCK_LABEL = 'ticker';

/** Stocks the records name, by ticker, with their asset class. Records that name a new ticker add its stock. */
export class StockService extends ImportService<StockDto, StockInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: StockField[] = ['ticker'];
  protected defaultSort: SortSpec<StockDto>[] = [{ column: 'ticker', order: 'asc' }];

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

  /** Only the asset class is changed in bulk. */
  protected override get batchFields(): string[] {
    return ['asset_class'];
  }

  /** A stock that records point at is kept, with one reason for every table of records. */
  protected override referencedMessage(): string {
    return errorReferenced('stocks', 'records');
  }
}
