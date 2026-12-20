import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { transferDirections } from '@db';
import type {
  DeleteResult,
  ExportOptions,
  FilterOptions,
  InsertResult,
  ListOptions,
  ListResult,
  Origin,
  ReadRepository,
  Relation,
  Repository,
  Selection,
  SortSpec,
  SumOptions,
  SumRow,
  Totals,
  TransferDirection,
  TransferType,
  UpdateResult,
  UpsertResult,
  transferSides,
  transfers,
  transfersFlatView,
} from '@db';
import {
  ConvertedService,
  convertibleFields,
  descriptionField,
  EnumField,
  PositiveNumberField,
  transactionIdField,
} from './core';
import type { ConvertedColumns, ConvertedInsert, ConvertedRow, CreateInputOf, Result, Transact } from './core';
import { accountIdField } from './accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

export type TransferSideDto = InferSelectModel<typeof transferSides>;
type TransferSideInsert = InferInsertModel<typeof transferSides>;

const sideFields = (currencyCodes: readonly string[], accounts: AccountService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    // What was sent or received is never nothing.
    original_amount: new PositiveNumberField('original_amount'),
    transfer_id: new PositiveNumberField('transfer_id', 0),
    direction: new EnumField('direction', transferDirections),
    account_id: accountIdField('account_id', accounts),
    description: descriptionField(),
    transaction_id: transactionIdField(),
  }) as const;

type SideFields = ReturnType<typeof sideFields>;

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/**
 * The sides of transfers as records of a converted table: each side is kept converted into every default currency
 * by its own date, amount, and currency. Written by `TransferStore` only.
 */
export class TransferSideService extends ConvertedService<TransferSideDto, TransferSideInsert, SideFields> {
  protected fields: SideFields;
  protected duplicateKey = [] as const;
  protected searchColumns: (keyof TransferSideDto)[] = [];
  protected defaultSort: SortSpec<TransferSideDto>[] = [{ column: 'id', order: 'asc' }];

  constructor(
    repository: Repository<TransferSideDto, TransferSideInsert>,
    readRepository: ReadRepository<TransferSideDto & ConvertedColumns>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = sideFields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      this.now,
    );
  }

  /**
   * Every pair of an account and a currency a side has, whatever its transfer.
   * @returns the pairs, each once.
   */
  accountCurrencies(): { account: number; currency: string }[] {
    return this.repository
      .distinct(['account_id', 'original_currency'])
      .map((side) => ({ account: side.account_id, currency: side.original_currency }));
  }

  /** The sides written while a run of many writes goes on; none outside one. */
  private written: TransferSideDto[] | null = null;

  /**
   * In a run of many writes the written sides are kept, and converted once when the run ends; a write that leaves
   * the converted amounts as they are keeps nothing.
   */
  protected override afterWrite(rows: TransferSideDto[]): void {
    if (this.keepsConverted) return;
    if (this.written) this.written.push(...rows);
    else super.afterWrite(rows);
  }

  /** A change of the account, the description, or the transfer of a side leaves its converted amounts as they are. */
  override update(id: number, patch: Partial<CreateInputOf<SideFields>>): Result<TransferSideDto> {
    return this.writing(patch, () => super.update(id, patch));
  }

  /**
   * Runs many writes of sides and converts the written sides once after them, so their rates are read together
   * rather than side by side. A run that throws converts nothing.
   * @param run - the writes.
   * @returns what the writes return.
   */
  batch<T>(run: () => T): T {
    if (this.written) return run();
    this.written = [];
    try {
      const result = run();
      // A side written more than once is converted as it was written last.
      const last = [...new Map(this.written.map((side) => [side.id, side])).values()];
      this.written = null;
      if (last.length > 0) super.afterWrite(last);
      return result;
    } finally {
      this.written = null;
    }
  }
}

/** A transfer with its two sides side by side; the columns of a side that does not exist are null. */
export type TransferRow = (typeof transfersFlatView)['$inferSelect'];

/** The columns of a transfer that are its own, and those of each of its sides. */
export const SIDE_COLUMNS = {
  outgoing: {
    id: 'outgoing_id',
    account_id: 'from_account_id',
    date: 'sent_date',
    original_amount: 'sent_amount',
    original_currency: 'sent_currency',
    description: 'sent_description',
    transaction_id: 'sent_transaction_id',
  },
  incoming: {
    id: 'incoming_id',
    account_id: 'to_account_id',
    date: 'received_date',
    original_amount: 'received_amount',
    original_currency: 'received_currency',
    description: 'received_description',
    transaction_id: 'received_transaction_id',
  },
} as const satisfies Record<TransferDirection, Record<string, keyof TransferRow>>;

/** The values of a side a caller writes, by the column of the side they go into. */
const SIDE_VALUES = [
  'account_id',
  'date',
  'original_amount',
  'original_currency',
  'description',
  'transaction_id',
] as const;
/** The values of a side the side is of: a side without them is not stored, whatever its transaction. */
const OWN_VALUES = SIDE_VALUES.filter((key) => key !== 'transaction_id');

/** What is written for a transfer: its type, its origin, and the values of each side. */
export type TransferInsert = {
  type?: TransferType;
  origin?: Origin;
  from_account_id?: number | null;
  sent_date?: string | null;
  sent_amount?: number | null;
  sent_currency?: string | null;
  sent_description?: string | null;
  sent_transaction_id?: number | null;
  to_account_id?: number | null;
  received_date?: string | null;
  received_amount?: number | null;
  received_currency?: string | null;
  received_description?: string | null;
  received_transaction_id?: number | null;
};

type TransferTableRow = InferSelectModel<typeof transfers>;
type TransferTableInsert = InferInsertModel<typeof transfers>;

/**
 * Transfers as one flat record each, stored as a row of `transfers` and a row of `transfer_sides` per side. Reads
 * go to the view that joins them; a write goes to both tables in one transaction. A side whose values are all none
 * is not stored.
 */
export class TransferStore implements Repository<TransferRow, TransferInsert> {
  readonly name = 'transfers';
  readonly columns: readonly (keyof TransferRow)[];

  constructor(
    private readonly table: Repository<TransferTableRow, TransferTableInsert>,
    private readonly flat: ReadRepository<TransferRow>,
    private readonly sides: TransferSideService,
    private readonly transact: Transact,
  ) {
    this.columns = flat.columns;
  }

  find(filter: Partial<TransferRow>): TransferRow[] {
    return this.flat.find(filter);
  }

  list(options: ListOptions<TransferRow>, total?: number): ListResult<TransferRow> {
    return this.flat.list(options, total);
  }

  export(options: ExportOptions<TransferRow>): TransferRow[] {
    return this.flat.export(options);
  }

  sum<K extends keyof TransferRow>(options: SumOptions<TransferRow, K>): SumRow<TransferRow, K>[] {
    return this.flat.sum(options);
  }

  totals(options: FilterOptions<TransferRow> & { column: keyof TransferRow }): Totals {
    return this.flat.totals(options);
  }

  filled(options: FilterOptions<TransferRow>): (keyof TransferRow)[] {
    return this.flat.filled(options);
  }

  min<K extends keyof TransferRow>(column: K): TransferRow[K] | null {
    return this.flat.min(column);
  }

  max<K extends keyof TransferRow>(column: K): TransferRow[K] | null {
    return this.flat.max(column);
  }

  years(column: keyof TransferRow): number[] {
    return this.flat.years(column);
  }

  distinct<K extends keyof TransferRow>(
    columns: readonly K[],
    options?: FilterOptions<TransferRow>,
  ): Pick<TransferRow, K>[] {
    return this.flat.distinct(columns, options);
  }

  insert(rows: TransferInsert[]): InsertResult<TransferRow, TransferInsert> {
    // The sides of all the rows are converted together: an import writes thousands of them.
    const ids = this.transact(() =>
      this.sides.batch(() =>
        rows.map((row) => {
          const id = this.add(row.type, row.origin);
          for (const direction of transferDirections) this.writeSide(id, direction, null, row);
          return id;
        }),
      ),
    );
    return { inserted: this.byIds(ids), duplicates: [] };
  }

  insertNew(rows: TransferInsert[]): TransferRow[] {
    return this.insert(rows).inserted;
  }

  /** Transfers have no key a stored one is found by, so nothing is written over. */
  upsert(): UpsertResult<TransferRow, TransferInsert> {
    throw new Error('Transfers cannot be upserted: they have no unique key');
  }

  /** As `upsert`. */
  replace(): void {
    throw new Error('Transfers cannot be replaced: they have no unique key');
  }

  update(selection: Selection<TransferRow>, patch: Partial<TransferInsert>): UpdateResult<TransferRow> {
    const stored = this.flat.export({ selection, sort: [] });
    this.transact(() => {
      for (const row of stored) {
        const own = { type: patch.type, origin: patch.origin };
        // The row of the transfer is written whatever changed, so it carries the time of the change.
        this.table.update([row.id], own.type === undefined && own.origin === undefined ? { type: row.type } : own);
        for (const direction of transferDirections) this.writeSide(row.id, direction, row, patch);
      }
    });
    return { updated: this.byIds(stored.map((row) => row.id)), duplicated: false };
  }

  delete(selection: Selection<TransferRow>): DeleteResult<TransferRow> {
    const stored = this.flat.export({ selection, sort: [] });
    // The sides, and their converted amounts, go with their transfer.
    this.table.delete(stored.map((row) => row.id));
    return { deleted: stored, blocked: [] };
  }

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }

  /**
   * Adds a transfer without sides.
   * @param type - its type; `transfer` when not given.
   * @param origin - its origin; manual when not given.
   * @returns the id of the transfer.
   */
  add(type?: TransferType, origin?: Origin): number {
    return this.table.insert([{ type, origin }]).inserted[0].id;
  }

  /**
   * Moves a side to another transfer.
   * @param sideId - the id of the side.
   * @param transferId - the transfer that gets it; it has no side of that direction.
   */
  moveSide(sideId: number, transferId: number): void {
    this.must(this.sides.update(sideId, { transfer_id: transferId }));
  }

  /**
   * Writes one side of a transfer: the stored values with the given ones over them. A side left with no value is
   * removed; a side that did not exist is added.
   * @param transferId - the transfer.
   * @param direction - the side.
   * @param stored - the transfer as stored; `null` for a new one.
   * @param values - the values given, by the columns of the flat record; a column left out is not changed.
   */
  private writeSide(
    transferId: number,
    direction: TransferDirection,
    stored: TransferRow | null,
    values: Partial<TransferInsert>,
  ): void {
    const columns = SIDE_COLUMNS[direction];
    const given = SIDE_VALUES.filter((key) => values[columns[key]] !== undefined);
    if (given.length === 0) return;
    const sideId = stored?.[columns.id] ?? null;
    const merged = Object.fromEntries(
      SIDE_VALUES.map((key) => [
        key,
        values[columns[key]] !== undefined ? values[columns[key]] : stored?.[columns[key]],
      ]),
    );
    if (OWN_VALUES.every((key) => merged[key] == null)) {
      if (sideId !== null) this.must(this.sides.delete(sideId));
    } else if (sideId === null) {
      const present = Object.entries(merged).filter(([, value]) => value != null);
      this.must(this.sides.create({ ...Object.fromEntries(present), transfer_id: transferId, direction }));
    } else {
      this.must(this.sides.update(sideId, Object.fromEntries(given.map((key) => [key, merged[key] ?? null]))));
    }
  }

  /** A write of a side the transfer service already checked does not fail; one that does undoes the whole write. */
  private must(result: { ok: boolean; issues?: { message: string }[] }): void {
    if (!result.ok) throw new Error((result.issues ?? []).map((issue) => issue.message).join('; '));
  }

  /** The transfers of the given ids, in the order of the ids. */
  private byIds(ids: number[]): TransferRow[] {
    if (ids.length === 0) return [];
    const byId = new Map(this.flat.export({ selection: ids, sort: [] }).map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}
