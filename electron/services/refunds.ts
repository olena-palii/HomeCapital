import { errorNotFound } from './core';
import type { Issue, Result } from './core';
import type { CategoryService } from './categories';
import type { CommissionService } from './commissions';
import type { DividendService } from './dividends';
import type { ExpenseService } from './expenses';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeService } from './incomes';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';
import { EXTERNAL } from './record-accounts';
import type { TaxService } from './taxes';

/** The tables whose records may be refunds: money that came back, linked to the record it gives back. */
export const REFUND_TABLES = ['expenses', 'incomes', 'dividends', 'commissions', 'taxes'] as const;
export type RefundTable = (typeof REFUND_TABLES)[number];

/** The tables whose records may be External: taken before the money reached any account. */
const EXTERNAL_TABLES: readonly RefundTable[] = ['commissions', 'taxes'];

/** Why a record takes no original: it gives nothing back. */
const NOT_A_REFUND: Issue = { message: 'Only a record with an amount below zero is linked to an original' };

/** The services of the tables with refunds. */
export type RefundServices = {
  expenses: ExpenseService;
  incomes: IncomeService;
  dividends: DividendService;
  commissions: CommissionService;
  taxes: TaxService;
};

/** What names the records of the tables with refunds. */
export type RefundLabels = {
  categories: CategoryService;
  incomeCategories: IncomeCategoryService;
  stocks: StockService;
};

/** A record of a table with refunds, as far as its refunds go. */
type RefundRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
  refund_of_id: number | null;
  /** The account of the record; none for the account Unknown. */
  account_id: number | null;
};

/** What every table with refunds does the same way, whatever its own columns. */
type RefundRows = {
  get(id: number): RefundRow | null;
  update(id: number, patch: { refund_of_id?: number | null; account_id?: number }): Result<unknown>;
  list(options: object): { items: RefundRow[] };
  selectedIds(selection: object): number[];
};

/** A refund of an original, as the details of the original list it. */
export type RefundItem = Pick<RefundRow, 'id' | 'date' | 'original_amount' | 'original_currency' | 'description'>;

/** The record a refund gives back, as the details of the refund show it. */
export type RefundOriginal = RefundItem & {
  /** What names the record on its page: the category of an expense or an income, the stock of a dividend, the type of a commission or a tax. */
  label: string;
  /** True for a tax or a commission taken before the money reached any account; left out by any other record. */
  external?: true;
};

/** A record a refund may be linked to, with what is left of it after the refunds it already has. */
export type RefundCandidate = RefundOriginal & { remainder: number };

/** Both ends of the link of a record: the original of a refund, or the refunds of an original. */
export type RecordRefunds = {
  /** The record this one gives back; none for a record that is not a linked refund. */
  original: RefundOriginal | null;
  /** The refunds of this record, by date. */
  items: RefundItem[];
  /** How much of the record its refunds give back, 0-100 and more; null when it cannot be worked out. */
  percent: number | null;
};

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The most records a search of candidates reads, newest first, and the most it gives. */
const CANDIDATES_READ = 1000;
const CANDIDATES_LIMIT = 100;

/** The columns of the file of the links of refunds: the table, the row of the refund, the row of its original. */
const LINK_HEADER = ['table', 'refund_row', 'original_row'];

/** Amounts are compared to the cent. */
const cents = (amount: number) => Math.round(amount * 100);

/** A row as its refunds and its original are shown. */
const itemOf = ({ id, date, original_amount, original_currency, description }: RefundRow): RefundItem => ({
  id,
  date,
  original_amount,
  original_currency,
  description,
});

/**
 * The link of a refund to its original: the record of the same table it gives back. The rules of the link and the
 * values a refund mirrors live in the service of each table; this is the one place that works across the tables.
 */
export class RefundService {
  constructor(
    private readonly services: RefundServices,
    private readonly labels: RefundLabels,
  ) {}

  /** The service of a table, as far as its refunds go. */
  private rows(table: RefundTable): RefundRows {
    return this.services[table];
  }

  /**
   * Points a refund at its original, in place of the one it had; the refund takes the mirrored values of it. When
   * one of the two has no account, it takes the account of the other, unless its own rules keep it from that
   * account; two records with accounts keep them.
   * @param table - the table of both records.
   * @param refundId - the id of the refund.
   * @param originalId - the id of the record it gives back.
   * @returns nothing, or why the two are not linked.
   */
  link(table: RefundTable, refundId: number, originalId: number): Result<void> {
    const rows = this.rows(table);
    const result = rows.update(refundId, { refund_of_id: originalId });
    if (!result.ok) return result;
    const [refund, original] = [rows.get(refundId), rows.get(originalId)];
    // A record that cannot take the account, for its currency or its broker, stays without one.
    if (refund && original && refund.account_id === null && original.account_id !== null)
      rows.update(refundId, { account_id: original.account_id });
    else if (refund && original && original.account_id === null && refund.account_id !== null)
      rows.update(originalId, { account_id: refund.account_id });
    return { ok: true, data: undefined };
  }

  /**
   * Leaves refunds linked to nothing; they keep their last values.
   * @param table - the table of the refunds.
   * @param refundIds - the ids of the refunds.
   * @returns how many were written, or the not found issue of an id.
   */
  unlink(table: RefundTable, refundIds: number[]): Result<number> {
    const rows = this.rows(table);
    const missing = refundIds.find((id) => rows.get(id) === null);
    if (missing !== undefined) return { ok: false, issues: [{ message: errorNotFound(missing) }] };
    for (const id of refundIds) {
      const result = rows.update(id, { refund_of_id: null });
      if (!result.ok) return result;
    }
    return { ok: true, data: refundIds.length };
  }

  /**
   * Both ends of the link of a record.
   * @param table - the table of the record.
   * @param id - the id of the record.
   * @returns the original of a linked refund, the refunds of an original by date, and the percent they give back:
   * none without refunds, with a refund in another currency, and for an original of nothing. Or the not found issue.
   */
  of(table: RefundTable, id: number): Result<RecordRefunds> {
    const rows = this.rows(table);
    const row = rows.get(id);
    if (!row) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const stored = row.refund_of_id === null ? null : rows.get(row.refund_of_id);
    const refunds = rows.list({ refund_of_id: [id], sortBy: 'date', sortOrder: 'asc', size: ALL }).items;
    const comparable =
      refunds.length > 0 &&
      row.original_amount !== 0 &&
      refunds.every((refund) => refund.original_currency === row.original_currency);
    const back = refunds.reduce((sum, refund) => sum - refund.original_amount, 0);
    return {
      ok: true,
      data: {
        original: stored ? this.described(table, [stored])[0] : null,
        items: refunds.map(itemOf),
        percent: comparable ? (back / row.original_amount) * 100 : null,
      },
    };
  }

  /**
   * The records a refund may be linked to: of its table, not refunds, in its currency, dated no later than it.
   * Without a search, only those whose remainder, the amount less the refunds already linked, is not below the
   * refund, and for a refund with an account only those on that account, without one, or External. With a search, the matching
   * records of any amount and any account. The exact remainder first, then newest first.
   * @param table - the table of the refund.
   * @param refundId - the id of the refund.
   * @param search - text to find the records by.
   * @returns the records, 100 at most, or why the record takes no original.
   */
  candidates(table: RefundTable, refundId: number, search?: string): Result<RefundCandidate[]> {
    const rows = this.rows(table);
    const refund = rows.get(refundId);
    if (!refund) return { ok: false, issues: [{ message: errorNotFound(refundId) }] };
    if (!(refund.original_amount < 0)) return { ok: false, issues: [NOT_A_REFUND] };
    const term = search?.trim();
    // A refund that reached an account may give back what was taken before the money reached any.
    const outside = EXTERNAL_TABLES.includes(table) ? [EXTERNAL] : [];
    const found = rows.list({
      refund: false,
      original_currency: [refund.original_currency],
      date_to: refund.date,
      search: term || undefined,
      ...(!term && refund.account_id !== null && { account_id: [refund.account_id, null, ...outside] }),
      size: CANDIDATES_READ,
    }).items;
    const taken = new Map<number, number>();
    const linked = found.length === 0 ? [] : rows.list({ refund_of_id: found.map((row) => row.id), size: ALL }).items;
    for (const other of linked) {
      if (other.id === refundId || other.refund_of_id === null) continue;
      // A refund in another currency gives back nothing that is counted in the currency of its original.
      if (other.original_currency !== refund.original_currency) continue;
      taken.set(other.refund_of_id, (taken.get(other.refund_of_id) ?? 0) - other.original_amount);
    }
    const wanted = cents(-refund.original_amount);
    const left = (row: RefundRow) => row.original_amount - (taken.get(row.id) ?? 0);
    const kept = found
      .filter((row) => term || cents(left(row)) >= wanted)
      .sort(
        (a, b) =>
          Number(cents(left(b)) === wanted) - Number(cents(left(a)) === wanted) ||
          b.date.localeCompare(a.date) ||
          b.id - a.id,
      )
      .slice(0, CANDIDATES_LIMIT);
    const described = this.described(table, kept);
    return { ok: true, data: kept.map((row, index) => ({ ...described[index], remainder: left(row) })) };
  }

  /**
   * The links of the refunds of every table, as the file of all data has them: the table, the row of the refund,
   * and the row of its original. A row number is the place of a row among all rows of its table by id, from 1.
   * @returns the header and a row per linked refund, table by table, in the order of the refunds.
   */
  exportLinks(): string[][] {
    const links = REFUND_TABLES.flatMap((table) => {
      const rows = this.rows(table);
      const refunds = rows.list({ linked: true, refund: true, sortBy: 'id', sortOrder: 'asc', size: ALL }).items;
      if (refunds.length === 0) return [];
      const rowOf = new Map([...rows.selectedIds({})].sort((a, b) => a - b).map((id, index) => [id, index + 1]));
      return refunds.flatMap((refund) => {
        const original = refund.refund_of_id === null ? undefined : rowOf.get(refund.refund_of_id);
        return original === undefined ? [] : [[table, String(rowOf.get(refund.id)), String(original)]];
      });
    });
    return [LINK_HEADER, ...links];
  }

  /**
   * Links the refunds of an imported folder by the rows of the link file.
   * @param data - the link file, header first.
   * @param ids - what each data row of each imported file was stored as, by the name of its table.
   * @returns how many links were made, and how many were not: a row that was not stored, a row number of no row,
   * a table without refunds, and a pair that is not a refund and a record it may give back.
   */
  importLinks(data: string[][], ids: Partial<Record<string, (number | null)[]>>): { linked: number; failed: number } {
    const [header = [], ...rows] = data;
    const cell = (row: string[], column: string) => (row[header.indexOf(column)] ?? '').trim();
    const stored = (table: string, text: string) =>
      /^\d+$/.test(text) ? (ids[table]?.[Number(text) - 1] ?? undefined) : undefined;
    let linked = 0;
    for (const row of rows) {
      const table = cell(row, 'table') as RefundTable;
      if (!REFUND_TABLES.includes(table)) continue;
      const refundId = stored(table, cell(row, 'refund_row'));
      const originalId = stored(table, cell(row, 'original_row'));
      if (refundId === undefined || originalId === undefined) continue;
      if (this.link(table, refundId, originalId).ok) linked += 1;
    }
    return { linked, failed: rows.length - linked };
  }

  /**
   * Rows with what names them on their page.
   * @param table - the table of the rows.
   * @param rows - the rows.
   * @returns per row, what the details of a refund show of its original.
   */
  private described(table: RefundTable, rows: RefundRow[]): RefundOriginal[] {
    const { categories, incomeCategories, stocks } = this.labels;
    const names = {
      expenses: () => categories.labelsBy('name'),
      incomes: () => incomeCategories.labelsBy('name'),
      dividends: () => stocks.labelsBy(STOCK_LABEL),
    };
    const key = { expenses: 'category_id', incomes: 'category_id', dividends: 'stock_id' } as const;
    const byId = table === 'commissions' || table === 'taxes' || rows.length === 0 ? null : names[table]();
    return rows.map((row) => {
      const values = row as unknown as Record<string, unknown>;
      const label =
        table === 'commissions' || table === 'taxes'
          ? String(values.type)
          : (byId?.get(values[key[table]] as number) ?? '');
      return { ...itemOf(row), label, ...(values.external === true && { external: true as const }) };
    });
  }
}
