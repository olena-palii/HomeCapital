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

const ID_DECIMALS = 0;

const sideFields = (currencyCodes: readonly string[], accounts: AccountService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    original_amount: new PositiveNumberField('original_amount'),
    transfer_id: new PositiveNumberField('transfer_id', ID_DECIMALS),
    direction: new EnumField('direction', transferDirections),
    account_id: accountIdField('account_id', accounts),
    description: descriptionField(),
    transaction_id: transactionIdField(),
  }) as const;

type SideFields = ReturnType<typeof sideFields>;

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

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
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      this.now,
    );
  }

  accountCurrencies(): { account: number; currency: string }[] {
    return this.repository
      .distinct(['account_id', 'original_currency'])
      .map((side) => ({ account: side.account_id, currency: side.original_currency }));
  }

  private writtenInBatch: TransferSideDto[] | null = null;

  protected override afterWrite(rows: TransferSideDto[]): void {
    if (this.keepsConverted) return;
    if (this.writtenInBatch) this.writtenInBatch.push(...rows);
    else super.afterWrite(rows);
  }

  override update(id: number, patch: Partial<CreateInputOf<SideFields>>): Result<TransferSideDto> {
    return this.writing(patch, () => super.update(id, patch));
  }

  batch<T>(run: () => T): T {
    if (this.writtenInBatch) return run();
    this.writtenInBatch = [];
    try {
      const result = run();
      const lastWriteOfEachSide = [...new Map(this.writtenInBatch.map((side) => [side.id, side])).values()];
      this.writtenInBatch = null;
      if (lastWriteOfEachSide.length > 0) super.afterWrite(lastWriteOfEachSide);
      return result;
    } finally {
      this.writtenInBatch = null;
    }
  }
}

export type TransferRow = (typeof transfersFlatView)['$inferSelect'];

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

const SIDE_VALUES = [
  'account_id',
  'date',
  'original_amount',
  'original_currency',
  'description',
  'transaction_id',
] as const;
const VALUES_THAT_KEEP_A_SIDE = SIDE_VALUES.filter((key) => key !== 'transaction_id');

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
    const ids = this.transact(() =>
      this.sides.batch(() =>
        rows.map((row) => {
          const id = this.add(row.type, row.origin);
          for (const direction of transferDirections) this.writeSide(id, direction, null, row);
          return id;
        }),
      ),
    );
    return { inserted: this.byIdsInOrder(ids), duplicates: [] };
  }

  insertNew(rows: TransferInsert[]): TransferRow[] {
    return this.insert(rows).inserted;
  }

  upsert(): UpsertResult<TransferRow, TransferInsert> {
    throw new Error('Transfers cannot be upserted: they have no unique key');
  }

  replace(): void {
    throw new Error('Transfers cannot be replaced: they have no unique key');
  }

  update(selection: Selection<TransferRow>, patch: Partial<TransferInsert>): UpdateResult<TransferRow> {
    const stored = this.flat.export({ selection, sort: [] });
    this.transact(() => {
      for (const row of stored) {
        const own = { type: patch.type, origin: patch.origin };
        const sameTypeToStampUpdateTime = { type: row.type };
        this.table.update(
          [row.id],
          own.type === undefined && own.origin === undefined ? sameTypeToStampUpdateTime : own,
        );
        for (const direction of transferDirections) this.writeSide(row.id, direction, row, patch);
      }
    });
    return { updated: this.byIdsInOrder(stored.map((row) => row.id)), duplicated: false };
  }

  delete(selection: Selection<TransferRow>): DeleteResult<TransferRow> {
    const stored = this.flat.export({ selection, sort: [] });
    this.table.delete(stored.map((row) => row.id));
    return { deleted: stored, blocked: [] };
  }

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }

  add(type?: TransferType, origin?: Origin): number {
    return this.table.insert([{ type, origin }]).inserted[0].id;
  }

  moveSide(sideId: number, transferId: number): void {
    this.succeedOrRollBack(this.sides.update(sideId, { transfer_id: transferId }));
  }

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
    if (VALUES_THAT_KEEP_A_SIDE.every((key) => merged[key] == null)) {
      if (sideId !== null) this.succeedOrRollBack(this.sides.delete(sideId));
    } else if (sideId === null) {
      const present = Object.entries(merged).filter(([, value]) => value != null);
      this.succeedOrRollBack(this.sides.create({ ...Object.fromEntries(present), transfer_id: transferId, direction }));
    } else {
      this.succeedOrRollBack(
        this.sides.update(sideId, Object.fromEntries(given.map((key) => [key, merged[key] ?? null]))),
      );
    }
  }

  private succeedOrRollBack(result: { ok: boolean; issues?: { message: string }[] }): void {
    if (!result.ok) throw new Error((result.issues ?? []).map((issue) => issue.message).join('; '));
  }

  private byIdsInOrder(ids: number[]): TransferRow[] {
    if (ids.length === 0) return [];
    const byId = new Map(this.flat.export({ selection: ids, sort: [] }).map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}
