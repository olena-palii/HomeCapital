import { z } from 'zod';
import type { InferInsertModel } from 'drizzle-orm';
import type {
  DeleteResult,
  ExportOptions,
  FilterOptions,
  InsertResult,
  ListOptions,
  ListResult,
  ReadRepository,
  Relation,
  Repository,
  Selection,
  SortSpec,
  SumOptions,
  SumRow,
  Totals,
  UpdateResult,
  UpsertResult,
  cryptoCurrencies,
  cryptoCurrenciesView,
} from '@db';
import { errorFormat, errorRequired, Field, ImportService, StringField } from './core';
import type { CreateInputOf, FilterDtoOf, Issue, Result, TableSelection } from './core';
import type { CurrencyService } from './currencies';

/** A crypto currency with what the crypto accounts hold of it. */
export type CryptoCurrencyDto = (typeof cryptoCurrenciesView)['$inferSelect'];
export type CryptoCurrencyInsert = InferInsertModel<typeof cryptoCurrencies>;
export type CryptoCurrencyField = keyof CryptoCurrencyDto;

type CryptoCurrencyTableRow = (typeof cryptoCurrencies)['$inferSelect'];

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The table that keeps a crypto currency, as related records name it. */
const TRANSFERS = 'transfers';

const IN_USE = 'Crypto currencies with transfers cannot be deleted.';

/** Why a crypto currency that transfers have keeps its code. */
export const errorCryptoCodeKept = (code: string) => `${code} has transfers`;

/** Why a crypto currency cannot take the code of a currency of the catalog. */
export const errorCurrencyCode = (code: string) => `${code} code is taken by a regular currency`;

/**
 * Code of a crypto currency: 2 to 10 letters and digits, trimmed and stored in upper case; two codes are the same
 * ignoring case. Sorts as stored.
 */
class CryptoCodeField extends Field {
  /** @param name - field name used in error messages. */
  constructor(name: string) {
    const schema = z
      .string({ error: errorRequired(name) })
      .min(1, { error: errorRequired(name), abort: true })
      .regex(/^[A-Z0-9]{2,10}$/, { error: (i) => errorFormat(name, i.input, 'USDT') });
    const upper = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() : (v ?? undefined));
    super(z.preprocess(upper, schema), z.preprocess(upper, schema.optional()));
  }

  matchKey(value: unknown): unknown {
    return typeof value === 'string' ? value.trim().toUpperCase() : value;
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

const fields = {
  code: new CryptoCodeField('code').unique(),
  name: new StringField('name', 100),
} as const;

type Fields = typeof fields;

type CryptoCurrencyList = ImportService<CryptoCurrencyDto, CryptoCurrencyInsert, Fields>['list'];
/**
 * What `CryptoCurrencyService.list` takes: sort, search, and pagination, and the year whose end the quantities are
 * of; without a year they are of every year.
 */
export type CryptoCurrencyListOptions = NonNullable<Parameters<CryptoCurrencyList>[0]> & { year?: number };
/** A listed crypto currency: with the number of transfers that have it, which keep it and its code. */
export type CryptoCurrencyListRow = CryptoCurrencyDto & { transfers: number };
export type CryptoCurrencyListResult = Omit<ReturnType<CryptoCurrencyList>, 'items'> & {
  items: CryptoCurrencyListRow[];
};

/**
 * The crypto currencies as records with their quantity: reads go to the view that counts it, writes to the table.
 */
export class CryptoCurrencyStore implements Repository<CryptoCurrencyDto, CryptoCurrencyInsert> {
  readonly name = 'crypto_currencies';
  readonly columns: readonly CryptoCurrencyField[];

  /** How many transfers have a crypto currency; none until the transfers register. */
  private transferCount: (code: string) => number = () => 0;

  constructor(
    private readonly table: Repository<CryptoCurrencyTableRow, CryptoCurrencyInsert>,
    private readonly view: ReadRepository<CryptoCurrencyDto>,
  ) {
    this.columns = view.columns;
  }

  find(filter: Partial<CryptoCurrencyDto>): CryptoCurrencyDto[] {
    return this.view.find(filter);
  }

  list(options: ListOptions<CryptoCurrencyDto>, total?: number): ListResult<CryptoCurrencyDto> {
    return this.view.list(options, total);
  }

  export(options: ExportOptions<CryptoCurrencyDto>): CryptoCurrencyDto[] {
    return this.view.export(options);
  }

  sum<K extends CryptoCurrencyField>(options: SumOptions<CryptoCurrencyDto, K>): SumRow<CryptoCurrencyDto, K>[] {
    return this.view.sum(options);
  }

  totals(options: FilterOptions<CryptoCurrencyDto> & { column: CryptoCurrencyField }): Totals {
    return this.view.totals(options);
  }

  min<K extends CryptoCurrencyField>(column: K): CryptoCurrencyDto[K] | null {
    return this.view.min(column);
  }

  max<K extends CryptoCurrencyField>(column: K): CryptoCurrencyDto[K] | null {
    return this.view.max(column);
  }

  years(column: CryptoCurrencyField): number[] {
    return this.view.years(column);
  }

  distinct<K extends CryptoCurrencyField>(columns: readonly K[]): Pick<CryptoCurrencyDto, K>[] {
    return this.view.distinct(columns);
  }

  insert(rows: CryptoCurrencyInsert[]): InsertResult<CryptoCurrencyDto, CryptoCurrencyInsert> {
    const { inserted, duplicates } = this.table.insert(rows);
    return { inserted: this.read(inserted), duplicates };
  }

  insertNew(rows: CryptoCurrencyInsert[]): CryptoCurrencyDto[] {
    return this.read(this.table.insertNew(rows));
  }

  upsert(rows: CryptoCurrencyInsert[]): UpsertResult<CryptoCurrencyDto, CryptoCurrencyInsert> {
    const { inserted, updated, duplicates } = this.table.upsert(rows);
    return { inserted: this.read(inserted), updated: this.read(updated), duplicates };
  }

  replace(rows: CryptoCurrencyInsert[]): void {
    this.table.replace(rows);
  }

  update(
    selection: Selection<CryptoCurrencyDto>,
    patch: Partial<CryptoCurrencyInsert>,
  ): UpdateResult<CryptoCurrencyDto> {
    const { updated, duplicated } = this.table.update(this.ids(selection), patch);
    return { updated: this.read(updated), duplicated };
  }

  /** A crypto currency that transfers have is kept, and reported as referenced by them. */
  delete(selection: Selection<CryptoCurrencyDto>): DeleteResult<CryptoCurrencyDto> {
    const selected = this.view.export({ selection, sort: [] });
    const kept = selected.filter((row) => this.transferCount(row.code) > 0);
    const free = new Map(selected.filter((row) => !kept.includes(row)).map((row) => [row.id, row]));
    const { deleted } = this.table.delete([...free.keys()]);
    return {
      deleted: deleted.map((row) => free.get(row.id) as CryptoCurrencyDto),
      blocked: kept.map((row) => ({ row, referencedBy: TRANSFERS })),
    };
  }

  /** The transfers that have the crypto currency of an id; none without any. */
  relations(id: number): Relation[] {
    const [row] = this.view.find({ id });
    const count = row ? this.transferCount(row.code) : 0;
    return count > 0 ? [{ table: TRANSFERS, count, currencies: [] }] : [];
  }

  /**
   * Registers the transfers, which point at a crypto currency by its code and not by a key of the database.
   * @param countOf - the number of transfers with the crypto currency of this code on either side.
   */
  setTransfersSource(countOf: (code: string) => number): void {
    this.transferCount = countOf;
  }

  /** The ids of the selected crypto currencies. */
  private ids(selection: Selection<CryptoCurrencyDto>): number[] {
    return Array.isArray(selection) ? selection : this.view.export({ selection, sort: [] }).map((row) => row.id);
  }

  /** The written rows as the view gives them, in the order they were written. */
  private read(rows: CryptoCurrencyTableRow[]): CryptoCurrencyDto[] {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const byId = new Map(this.view.export({ selection: ids, sort: [] }).map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}

/**
 * The crypto currencies the user keeps, each with what the crypto accounts hold of it. Their amounts are never
 * converted, so nothing here knows a rate.
 */
export class CryptoCurrencyService extends ImportService<CryptoCurrencyDto, CryptoCurrencyInsert, Fields> {
  protected fields = fields;
  protected searchColumns: CryptoCurrencyField[] = ['code', 'name'];
  protected defaultSort: SortSpec<CryptoCurrencyDto>[] = [{ column: 'code', order: 'asc' }];
  /** The crypto currencies are changed one by one. */
  protected override get batchFields(): string[] {
    return [];
  }

  constructor(
    private readonly store: CryptoCurrencyStore,
    private readonly currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(store, now);
  }

  /**
   * Registers the transfers, so a crypto currency they have is kept, keeps its code, and lists them among its
   * related records.
   * @param countOf - the number of transfers with the crypto currency of this code on either side.
   */
  setTransfersSource(countOf: (code: string) => number, quantitiesAt: (date: string) => Map<string, number>): void {
    this.store.setTransfersSource(countOf);
    this.quantitiesAt = quantitiesAt;
  }

  /** What the crypto accounts held of each crypto currency at the end of a day; nothing until the transfers register. */
  private quantitiesAt: (date: string) => Map<string, number> = () => new Map();

  /**
   * Lists the crypto currencies; each row also says how many transfers have it. With a year the quantity of each is
   * what the crypto accounts held at the end of that year, and the list is sorted and paged by it.
   */
  override list(options: CryptoCurrencyListOptions = {}): CryptoCurrencyListResult {
    const { year, ...rest } = options;
    const counted = (row: CryptoCurrencyDto) => ({ ...row, transfers: this.store.relations(row.id)[0]?.count ?? 0 });
    const result = super.list(rest);
    if (year === undefined) return { ...result, items: result.items.map(counted) };
    if (rest.sortBy !== 'quantity') return { ...result, items: this.ofYear(result.items, year).map(counted) };
    // The stored order knows the quantity of every year only: every row is read in the default order, which
    // breaks the ties, and sorted by the quantity of the year.
    const every = super.list({ ...rest, sortBy: undefined, page: 1, size: ALL }).items;
    const start = (result.page - 1) * result.size;
    const items = this.ofYear(every, year, rest.sortOrder).slice(start, start + result.size);
    return { ...result, items: items.map(counted) };
  }

  /**
   * Rows with the quantity the crypto accounts held at the end of a year.
   * @param rows - the crypto currencies, in the default order when they are sorted here.
   * @param year - the year.
   * @param order - sorts the rows by that quantity; without it they keep their order.
   * @returns the rows with the quantity of the year.
   */
  private ofYear(rows: CryptoCurrencyDto[], year: number, order?: 'asc' | 'desc'): CryptoCurrencyDto[] {
    const held = this.quantitiesAt(`${year}-12-31`);
    const ofYear = rows.map((row) => ({ ...row, quantity: held.get(row.code) ?? 0 }));
    if (order === undefined) return ofYear;
    const sign = order === 'desc' ? -1 : 1;
    return ofYear.sort((a, b) => sign * (a.quantity - b.quantity));
  }

  /** With a year the exported quantity of each crypto currency is of the end of that year, as in the list. */
  protected override exportRows(selection: TableSelection<FilterDtoOf<Fields>, CryptoCurrencyDto>): object[] {
    if (Array.isArray(selection)) return super.exportRows(selection);
    const { year, ...rest } = selection as typeof selection & { year?: number };
    if (year === undefined) return super.exportRows(rest);
    if (rest.sortBy !== 'quantity') return this.ofYear(super.exportRows(rest) as CryptoCurrencyDto[], year);
    const every = super.exportRows({ ...rest, sortBy: undefined }) as CryptoCurrencyDto[];
    return this.ofYear(every, year, rest.sortOrder ?? 'asc');
  }

  /** The code of a crypto currency that transfers have stays: they hold it as text. Its name can change. */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<CryptoCurrencyDto> {
    const stored = this.get(id);
    const code = typeof patch.code === 'string' ? this.matchKey('code', patch.code) : undefined;
    if (stored && code !== undefined && code !== stored.code && this.store.relations(id).length > 0)
      return { ok: false, issues: [{ field: 'code', message: errorCryptoCodeKept(stored.code) }] };
    return super.update(id, patch);
  }

  /** One reason for a crypto currency that transfers have. */
  protected override referencedMessage(): string {
    return IN_USE;
  }

  /**
   * The codes of every crypto currency.
   * @returns the codes, in no order.
   */
  codes(): string[] {
    return this.repository.distinct(['code']).map((row) => row.code);
  }

  /** A code of the catalog of currencies is not the code of a crypto currency. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const catalog = this.currencies.list({ size: ALL }).items.map((currency) => currency.code);
    return catalog.includes(row.code as string)
      ? [{ field: 'code', message: errorCurrencyCode(row.code as string) }]
      : [];
  }
}
