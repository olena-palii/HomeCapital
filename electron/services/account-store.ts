import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  accountIdentifiers,
  accounts,
  DeleteResult,
  ExportOptions,
  FilterOptions,
  InsertResult,
  ListOptions,
  ListResult,
  Relation,
  Repository,
  Selection,
  SumOptions,
  SumRow,
  Totals,
  UpdateResult,
  UpsertResult,
} from '@db';
import type { Transact } from './core';

type AccountTableRow = InferSelectModel<typeof accounts>;
type AccountTableInsert = InferInsertModel<typeof accounts>;
type IdentifierRow = InferSelectModel<typeof accountIdentifiers>;
type IdentifierInsert = InferInsertModel<typeof accountIdentifiers>;

/** An account with the values the statements of its institution use for it, its last four digits first. */
export type AccountRow = AccountTableRow & { identifiers: string[] };
/** What is written of an account; identifiers left out stay as they are. */
export type AccountRowInsert = AccountTableInsert & { identifiers?: string[] };

/**
 * An identifier as identifiers are compared: ignoring case and spaces.
 * @param value - the identifier.
 */
export function identifierKey(value: string): string {
  return value.replace(/\s/g, '').toLowerCase();
}

/**
 * The identifiers of an account: the last four digits first, then the others, each once, blank ones left out.
 * @param lastFour - the last four digits of the account; none without them.
 * @param values - the other identifiers.
 */
export function identifiersOf(lastFour: string | null | undefined, values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of [lastFour ?? '', ...values].map((v) => v.trim())) {
    if (!value || seen.has(identifierKey(value))) continue;
    seen.add(identifierKey(value));
    out.push(value);
  }
  return out;
}

/**
 * Accounts with their identifiers: read from the table of accounts with the identifiers of each, written to both in
 * one transaction. An account is still one flat record to its service.
 */
export class AccountStore implements Repository<AccountRow, AccountRowInsert, keyof AccountTableRow> {
  readonly name = 'accounts';
  readonly columns: readonly (keyof AccountTableRow)[];

  constructor(
    private readonly table: Repository<AccountTableRow, AccountTableInsert>,
    private readonly identifiers: Repository<IdentifierRow, IdentifierInsert>,
    private readonly transact: Transact,
  ) {
    this.columns = table.columns;
  }

  find(filter: Partial<AccountRow>): AccountRow[] {
    const { identifiers, ...own } = filter;
    void identifiers;
    return this.withIdentifiers(this.table.find(own));
  }

  list(options: ListOptions<AccountRow>, total?: number): ListResult<AccountRow> {
    const result = this.table.list(options as ListOptions<AccountTableRow>, total);
    return { ...result, items: this.withIdentifiers(result.items) };
  }

  export(options: ExportOptions<AccountRow>): AccountRow[] {
    return this.withIdentifiers(this.table.export(options as ExportOptions<AccountTableRow>));
  }

  sum<K extends keyof AccountRow>(options: SumOptions<AccountRow, K>): SumRow<AccountRow, K>[] {
    return this.table.sum(options as never) as unknown as SumRow<AccountRow, K>[];
  }

  totals(options: FilterOptions<AccountRow> & { column: keyof AccountRow }): Totals {
    return this.table.totals(options as never);
  }

  filled(options: FilterOptions<AccountRow>): (keyof AccountTableRow)[] {
    return this.table.filled(options as FilterOptions<AccountTableRow>);
  }

  min<K extends keyof AccountRow>(column: K): AccountRow[K] | null {
    return this.table.min(column as keyof AccountTableRow) as AccountRow[K] | null;
  }

  max<K extends keyof AccountRow>(column: K): AccountRow[K] | null {
    return this.table.max(column as keyof AccountTableRow) as AccountRow[K] | null;
  }

  years(column: keyof AccountRow): number[] {
    return this.table.years(column as keyof AccountTableRow);
  }

  distinct<K extends keyof AccountRow>(columns: readonly K[]): Pick<AccountRow, K>[] {
    return this.table.distinct(columns as never) as unknown as Pick<AccountRow, K>[];
  }

  insert(rows: AccountRowInsert[]): InsertResult<AccountRow, AccountRowInsert> {
    return this.transact(() => {
      const own = rows.map(({ identifiers, ...row }) => {
        void identifiers;
        return row;
      });
      const { inserted, duplicates } = this.table.insert(own);
      const given = new Map(own.map((row, index) => [row, rows[index]]));
      const kept = own.filter((row) => !duplicates.includes(row));
      inserted.forEach((account, index) => this.write(account, given.get(kept[index])?.identifiers ?? []));
      return {
        inserted: this.withIdentifiers(inserted),
        duplicates: duplicates.map((row) => given.get(row) as AccountRowInsert),
      };
    });
  }

  insertNew(rows: AccountRowInsert[]): AccountRow[] {
    return this.insert(rows).inserted;
  }

  /** Accounts are written by `insert` and `update` only. */
  upsert(): UpsertResult<AccountRow, AccountRowInsert> {
    throw new Error('Accounts cannot be upserted');
  }

  /** As `upsert`. */
  replace(): void {
    throw new Error('Accounts cannot be replaced');
  }

  update(selection: Selection<AccountRow>, patch: Partial<AccountRowInsert>): UpdateResult<AccountRow> {
    return this.transact(() => {
      const { identifiers, ...own } = patch;
      const before = this.export({ selection, sort: [] });
      const result =
        Object.keys(own).length > 0
          ? this.table.update(selection as Selection<AccountTableRow>, own)
          : { updated: this.table.export({ selection: before.map((row) => row.id), sort: [] }), duplicated: false };
      if (result.duplicated) return { updated: [], duplicated: true };
      if (identifiers !== undefined || own.last_four !== undefined) {
        const stored = new Map(before.map((row) => [row.id, row]));
        for (const account of result.updated) {
          const old = stored.get(account.id);
          const others = identifiers ?? (old?.identifiers ?? []).filter((value) => value !== old?.last_four);
          this.identifiers.delete({ filter: { account_id: account.id } });
          this.write(account, others);
        }
      }
      return { updated: this.withIdentifiers(result.updated), duplicated: false };
    });
  }

  delete(selection: Selection<AccountRow>): DeleteResult<AccountRow> {
    const result = this.table.delete(selection as Selection<AccountTableRow>);
    return {
      deleted: result.deleted.map((row) => ({ ...row, identifiers: [] })),
      blocked: result.blocked.map(({ row, referencedBy }) => ({ row: this.withIdentifiers([row])[0], referencedBy })),
    };
  }

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }

  /**
   * Writes the identifiers of an account: its last four digits and the given ones.
   * @param account - the account as stored.
   * @param values - the identifiers besides its last four digits.
   */
  private write(account: AccountTableRow, values: readonly string[]): void {
    const rows = identifiersOf(account.last_four, values).map((value) => ({
      account_id: account.id,
      value,
      origin: account.origin,
    }));
    if (rows.length > 0) this.identifiers.insert(rows);
  }

  /**
   * Adds to accounts their identifiers, the last four digits first, then in the order they were written.
   * @param rows - the accounts.
   */
  private withIdentifiers(rows: AccountTableRow[]): AccountRow[] {
    if (rows.length === 0) return [];
    const byAccount = new Map<number, string[]>();
    for (const { account_id: accountId, value } of this.identifiers.export({
      selection: {},
      sort: [{ column: 'id', order: 'asc' }],
    }))
      byAccount.set(accountId, [...(byAccount.get(accountId) ?? []), value]);
    return rows.map((row) => ({ ...row, identifiers: identifiersOf(row.last_four, byAccount.get(row.id) ?? []) }));
  }
}
