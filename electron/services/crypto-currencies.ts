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
import { errorFormat, errorRequired, Field, ImportService, StringField, zodIssues } from './core';
import type { CreateInputOf, FilterDtoOf, Issue, Result, TableSelection } from './core';
import type { CurrencyService } from './currencies';

/** A crypto currency with what was bought of it less what was sold. */
export type CryptoCurrencyDto = (typeof cryptoCurrenciesView)['$inferSelect'];
export type CryptoCurrencyInsert = InferInsertModel<typeof cryptoCurrencies>;
export type CryptoCurrencyField = keyof CryptoCurrencyDto;

type CryptoCurrencyTableRow = (typeof cryptoCurrencies)['$inferSelect'];

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

const IN_USE = 'Crypto currencies with crypto investments cannot be deleted.';

/** Why a crypto currency that crypto investments have keeps its code. */
export const errorCryptoCodeKept = (code: string) => `${code} has crypto investments`;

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
  name: new StringField('name', 100).nullable(),
} as const;

type Fields = typeof fields;

/** The code of a crypto currency as a record names its asset. */
const assetCode = new CryptoCodeField('asset');

type CryptoCurrencyList = ImportService<CryptoCurrencyDto, CryptoCurrencyInsert, Fields>['list'];
/**
 * What `CryptoCurrencyService.list` takes: sort, search, and pagination, and the year whose end the quantities are
 * of; without a year they are of every year.
 */
export type CryptoCurrencyListOptions = NonNullable<Parameters<CryptoCurrencyList>[0]> & { year?: number };
/** A listed crypto currency: with the number of crypto investments that have it, which keep it and its code. */
export type CryptoCurrencyListRow = CryptoCurrencyDto & { crypto_investments: number };
export type CryptoCurrencyListResult = Omit<ReturnType<CryptoCurrencyList>, 'items'> & {
  items: CryptoCurrencyListRow[];
};

/**
 * The crypto currencies as records with their quantity: reads go to the view that counts it, writes to the table.
 */
export class CryptoCurrencyStore implements Repository<CryptoCurrencyDto, CryptoCurrencyInsert> {
  readonly name = 'crypto_currencies';
  readonly columns: readonly CryptoCurrencyField[];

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

  filled(options: FilterOptions<CryptoCurrencyDto>): CryptoCurrencyField[] {
    return this.view.filled(options);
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

  distinct<K extends CryptoCurrencyField>(
    columns: readonly K[],
    options?: FilterOptions<CryptoCurrencyDto>,
  ): Pick<CryptoCurrencyDto, K>[] {
    return this.view.distinct(columns, options);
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

  /** A crypto currency that crypto investments have is kept, and reported as referenced by them. */
  delete(selection: Selection<CryptoCurrencyDto>): DeleteResult<CryptoCurrencyDto> {
    const selected = new Map(this.view.export({ selection, sort: [] }).map((row) => [row.id, row]));
    const { deleted, blocked } = this.table.delete([...selected.keys()]);
    return {
      deleted: deleted.map((row) => selected.get(row.id) as CryptoCurrencyDto),
      blocked: blocked.map(({ row, referencedBy }) => ({
        row: selected.get(row.id) as CryptoCurrencyDto,
        referencedBy,
      })),
    };
  }

  /** The crypto investments that have the crypto currency of an id; none without any. */
  relations(id: number): Relation[] {
    return this.table.relations(id);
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
 * The crypto currencies the user keeps, each with what was bought of it less what was sold. They have no rate.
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
   * Registers the crypto investments, whose quantities at the end of a day give the quantity of a year.
   * @param quantitiesAt - what was bought less what was sold of each crypto currency, by its id, up to a day.
   */
  setQuantitiesSource(quantitiesAt: (date: string) => Map<number, number>): void {
    this.quantitiesAt = quantitiesAt;
  }

  /** What was held of each crypto currency at the end of a day, by its id; nothing until the crypto investments register. */
  private quantitiesAt: (date: string) => Map<number, number> = () => new Map();

  /**
   * Lists the crypto currencies; each row also says how many crypto investments have it. With a year the quantity of
   * each is what was held at the end of that year, and the list is sorted and paged by it.
   */
  override list(options: CryptoCurrencyListOptions = {}): CryptoCurrencyListResult {
    const { year, ...rest } = options;
    const counted = (row: CryptoCurrencyDto) => ({
      ...row,
      crypto_investments: this.store.relations(row.id).reduce((sum, relation) => sum + relation.count, 0),
    });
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
   * Rows with the quantity held at the end of a year.
   * @param rows - the crypto currencies, in the default order when they are sorted here.
   * @param year - the year.
   * @param order - sorts the rows by that quantity; without it they keep their order.
   * @returns the rows with the quantity of the year.
   */
  private ofYear(rows: CryptoCurrencyDto[], year: number, order?: 'asc' | 'desc'): CryptoCurrencyDto[] {
    const held = this.quantitiesAt(`${year}-12-31`);
    const ofYear = rows.map((row) => ({ ...row, quantity: held.get(row.id) ?? 0 }));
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

  /** The code of a crypto currency that crypto investments have stays. Its name can change. */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<CryptoCurrencyDto> {
    const stored = this.get(id);
    const code = typeof patch.code === 'string' ? this.matchKey('code', patch.code) : undefined;
    if (stored && code !== undefined && code !== stored.code && this.store.relations(id).length > 0)
      return { ok: false, issues: [{ field: 'code', message: errorCryptoCodeKept(stored.code) }] };
    return super.update(id, patch);
  }

  /** One reason for a crypto currency that crypto investments have. */
  protected override referencedMessage(): string {
    return IN_USE;
  }

  /**
   * The crypto currency of a code.
   * @param code - the code, in any case and with spaces around it.
   */
  findByCode(code: string): CryptoCurrencyDto | null {
    return this.repository.find({ code: this.matchKey('code', code) as string })[0] ?? null;
  }

  /**
   * Every crypto currency, for fields that pick one.
   * @returns the crypto currencies A→Z by code.
   */
  choices(): CryptoCurrencyDto[] {
    return this.repository.export({ selection: {}, sort: this.toRepoSort() });
  }

  /**
   * Runs a write of a record with the crypto currency a typed code names: found, or added without a name when new;
   * an added crypto currency is removed again when the write fails.
   * @param input - the values to write; `asset` is a code, as typed.
   * @param write - the write, given the values with `asset_id` in place of `asset`.
   * @returns the result of the write, or the issues of the code under the field `asset`.
   */
  withAsset<T, R>(input: T & { asset?: unknown }, write: (resolved: T) => Result<R>): Result<R> {
    const { asset, ...rest } = input;
    if (asset === undefined) return write(rest as T);
    const parsed = assetCode.schema.safeParse(asset);
    if (!parsed.success)
      return { ok: false, issues: zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'asset' })) };
    const code = parsed.data as string;
    const stored = this.findByCode(code);
    const added = stored ? undefined : this.createImported({ code });
    if (added && !added.ok)
      return { ok: false, issues: added.issues.map(({ message }) => ({ field: 'asset', message })) };
    const id = stored?.id ?? (added as { data: { id: number } }).data.id;
    const result = write({ ...rest, asset_id: id } as T);
    if (!result.ok && added) this.delete(id);
    return result;
  }

  /**
   * The ids of the crypto currencies of the given codes.
   * @param codes - codes, compared ignoring case and spaces; blank ones are left out.
   */
  idsOf(codes: unknown[]): number[] {
    return codes
      .filter((code): code is string => typeof code === 'string' && code.trim() !== '')
      .map((code) => this.findByCode(code)?.id)
      .filter((id) => id !== undefined);
  }

  /**
   * The ids of the crypto currencies whose code or name contains a search term.
   * @param term - the term, compared ignoring case.
   */
  idsMatching(term: string): number[] {
    const lower = term.toLowerCase();
    return this.choices()
      .filter((crypto) => crypto.code.toLowerCase().includes(lower) || crypto.name?.toLowerCase().includes(lower))
      .map((crypto) => crypto.id);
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
