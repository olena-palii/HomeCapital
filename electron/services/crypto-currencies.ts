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

export type CryptoCurrencyDto = (typeof cryptoCurrenciesView)['$inferSelect'];
export type CryptoCurrencyInsert = InferInsertModel<typeof cryptoCurrencies>;
export type CryptoCurrencyField = keyof CryptoCurrencyDto;

type CryptoCurrencyTableRow = (typeof cryptoCurrencies)['$inferSelect'];

const PAGE_SIZE_ALL = Number.MAX_SAFE_INTEGER;

const IN_USE = 'Crypto currencies with crypto investments cannot be deleted.';

export const errorCryptoCodeKept = (code: string) => `${code} has crypto investments`;

export const errorCurrencyCode = (code: string) => `${code} code is taken by a regular currency`;

class CryptoCodeField extends Field {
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

const typedAssetCode = new CryptoCodeField('asset');

type CryptoCurrencyList = ImportService<CryptoCurrencyDto, CryptoCurrencyInsert, Fields>['list'];
export type CryptoCurrencyListOptions = NonNullable<Parameters<CryptoCurrencyList>[0]> & { year?: number };
export type CryptoCurrencyListRow = CryptoCurrencyDto & { crypto_investments: number };
export type CryptoCurrencyListResult = Omit<ReturnType<CryptoCurrencyList>, 'items'> & {
  items: CryptoCurrencyListRow[];
};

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

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }

  private ids(selection: Selection<CryptoCurrencyDto>): number[] {
    return Array.isArray(selection) ? selection : this.view.export({ selection, sort: [] }).map((row) => row.id);
  }

  private read(rows: CryptoCurrencyTableRow[]): CryptoCurrencyDto[] {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const byId = new Map(this.view.export({ selection: ids, sort: [] }).map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}

export class CryptoCurrencyService extends ImportService<CryptoCurrencyDto, CryptoCurrencyInsert, Fields> {
  protected fields = fields;
  protected searchColumns: CryptoCurrencyField[] = ['code', 'name'];
  protected defaultSort: SortSpec<CryptoCurrencyDto>[] = [{ column: 'code', order: 'asc' }];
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

  setQuantitiesSource(quantitiesAt: (date: string) => Map<number, number>): void {
    this.quantitiesAt = quantitiesAt;
  }

  private quantitiesAt: (date: string) => Map<number, number> = () => new Map();

  override list(options: CryptoCurrencyListOptions = {}): CryptoCurrencyListResult {
    const { year, ...rest } = options;
    const counted = (row: CryptoCurrencyDto) => ({
      ...row,
      crypto_investments: this.store.relations(row.id).reduce((sum, relation) => sum + relation.count, 0),
    });
    const result = super.list(rest);
    if (year === undefined) return { ...result, items: result.items.map(counted) };
    if (rest.sortBy !== 'quantity') return { ...result, items: this.ofYear(result.items, year).map(counted) };
    const everyRowInDefaultOrderForTies = super.list({
      ...rest,
      sortBy: undefined,
      page: 1,
      size: PAGE_SIZE_ALL,
    }).items;
    const start = (result.page - 1) * result.size;
    const items = this.ofYear(everyRowInDefaultOrderForTies, year, rest.sortOrder).slice(start, start + result.size);
    return { ...result, items: items.map(counted) };
  }

  private ofYear(rows: CryptoCurrencyDto[], year: number, order?: 'asc' | 'desc'): CryptoCurrencyDto[] {
    const held = this.quantitiesAt(`${year}-12-31`);
    const ofYear = rows.map((row) => ({ ...row, quantity: held.get(row.id) ?? 0 }));
    if (order === undefined) return ofYear;
    const sign = order === 'desc' ? -1 : 1;
    return ofYear.sort((a, b) => sign * (a.quantity - b.quantity));
  }

  protected override exportRows(selection: TableSelection<FilterDtoOf<Fields>, CryptoCurrencyDto>): object[] {
    if (Array.isArray(selection)) return super.exportRows(selection);
    const { year, ...rest } = selection as typeof selection & { year?: number };
    if (year === undefined) return super.exportRows(rest);
    if (rest.sortBy !== 'quantity') return this.ofYear(super.exportRows(rest) as CryptoCurrencyDto[], year);
    const every = super.exportRows({ ...rest, sortBy: undefined }) as CryptoCurrencyDto[];
    return this.ofYear(every, year, rest.sortOrder ?? 'asc');
  }

  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<CryptoCurrencyDto> {
    const stored = this.get(id);
    const code = typeof patch.code === 'string' ? this.matchKey('code', patch.code) : undefined;
    if (stored && code !== undefined && code !== stored.code && this.store.relations(id).length > 0)
      return { ok: false, issues: [{ field: 'code', message: errorCryptoCodeKept(stored.code) }] };
    return super.update(id, patch);
  }

  protected override referencedMessage(): string {
    return IN_USE;
  }

  findByCode(code: string): CryptoCurrencyDto | null {
    return this.repository.find({ code: this.matchKey('code', code) as string })[0] ?? null;
  }

  choices(): CryptoCurrencyDto[] {
    return this.repository.export({ selection: {}, sort: this.toRepoSort() });
  }

  withAsset<T, R>(input: T & { asset?: unknown }, write: (resolved: T) => Result<R>): Result<R> {
    const { asset, ...rest } = input;
    if (asset === undefined) return write(rest as T);
    const parsed = typedAssetCode.schema.safeParse(asset);
    if (!parsed.success)
      return { ok: false, issues: zodIssues(parsed.error).map((issue) => ({ ...issue, field: 'asset' })) };
    const code = parsed.data as string;
    const stored = this.findByCode(code);
    const addedForThisWrite = stored ? undefined : this.createImported({ code });
    if (addedForThisWrite && !addedForThisWrite.ok)
      return { ok: false, issues: addedForThisWrite.issues.map(({ message }) => ({ field: 'asset', message })) };
    const id = stored?.id ?? (addedForThisWrite as { data: { id: number } }).data.id;
    const result = write({ ...rest, asset_id: id } as T);
    if (!result.ok && addedForThisWrite) this.delete(id);
    return result;
  }

  idsOf(codes: unknown[]): number[] {
    return codes
      .filter((code): code is string => typeof code === 'string' && code.trim() !== '')
      .map((code) => this.findByCode(code)?.id)
      .filter((id) => id !== undefined);
  }

  idsMatching(term: string): number[] {
    const lower = term.toLowerCase();
    return this.choices()
      .filter((crypto) => crypto.code.toLowerCase().includes(lower) || crypto.name?.toLowerCase().includes(lower))
      .map((crypto) => crypto.id);
  }

  codes(): string[] {
    return this.repository.distinct(['code']).map((row) => row.code);
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const catalogCodes = this.currencies.list({ size: PAGE_SIZE_ALL }).items.map((currency) => currency.code);
    return catalogCodes.includes(row.code as string)
      ? [{ field: 'code', message: errorCurrencyCode(row.code as string) }]
      : [];
  }
}
