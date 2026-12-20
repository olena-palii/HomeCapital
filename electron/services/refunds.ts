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

export const REFUND_TABLES = ['expenses', 'incomes', 'dividends', 'commissions', 'taxes'] as const;
export type RefundTable = (typeof REFUND_TABLES)[number];

const EXTERNAL_TABLES: readonly RefundTable[] = ['commissions', 'taxes'];

const NOT_A_REFUND: Issue = { message: 'Only a record with an amount below zero is linked to an original' };

export type RefundServices = {
  expenses: ExpenseService;
  incomes: IncomeService;
  dividends: DividendService;
  commissions: CommissionService;
  taxes: TaxService;
};

export type RefundLabels = {
  categories: CategoryService;
  incomeCategories: IncomeCategoryService;
  stocks: StockService;
};

type RefundRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
  refund_of_id: number | null;
  account_id: number | null;
  transaction_id: number | null;
};

type RefundRows = {
  get(id: number): RefundRow | null;
  update(id: number, patch: { refund_of_id?: number | null; account_id?: number }): Result<unknown>;
  list(options: object): { items: RefundRow[] };
  selectedIds(selection: object): number[];
};

export type RefundItem = Pick<RefundRow, 'id' | 'date' | 'original_amount' | 'original_currency' | 'description'>;

export type RefundOriginal = RefundItem & {
  label: string;
  external?: true;
};

export type RefundCandidate = RefundOriginal & { remainder: number };

export type RecordRefunds = {
  original: RefundOriginal | null;
  items: RefundItem[];
  percent: number | null;
};

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const CANDIDATES_READ = 1000;
const CANDIDATES_LIMIT = 100;

const toCents = (amount: number) => Math.round(amount * 100);

const itemOf = ({ id, date, original_amount, original_currency, description }: RefundRow): RefundItem => ({
  id,
  date,
  original_amount,
  original_currency,
  description,
});

export class RefundService {
  constructor(
    private readonly services: RefundServices,
    private readonly labels: RefundLabels,
  ) {}

  private rows(table: RefundTable): RefundRows {
    return this.services[table];
  }

  link(table: RefundTable, refundId: number, originalId: number): Result<void> {
    const rows = this.rows(table);
    const result = rows.update(refundId, { refund_of_id: originalId });
    if (!result.ok) return result;
    const [refund, original] = [rows.get(refundId), rows.get(originalId)];
    if (refund && original) {
      if (refund.account_id === null && original.account_id !== null)
        rows.update(refundId, { account_id: original.account_id });
      else if (original.account_id === null && refund.account_id !== null)
        rows.update(originalId, { account_id: refund.account_id });
    }
    return { ok: true, data: undefined };
  }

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

  of(table: RefundTable, id: number): Result<RecordRefunds> {
    const rows = this.rows(table);
    const row = rows.get(id);
    if (!row) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const stored = row.refund_of_id === null ? null : rows.get(row.refund_of_id);
    const refunds = rows.list({ refund_of_id: [id], sortBy: 'date', sortOrder: 'asc', size: ALL_ROWS }).items;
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

  refundsOf(table: RefundTable, ids: number[]): { id: number; of: number; transaction_id: number }[] {
    if (ids.length === 0) return [];
    return this.rows(table)
      .list({ refund_of_id: ids, transaction: true, size: ALL_ROWS })
      .items.flatMap(({ id, refund_of_id: of, transaction_id }) =>
        of === null || transaction_id === null ? [] : [{ id, of, transaction_id }],
      );
  }

  candidates(table: RefundTable, refundId: number, search?: string): Result<RefundCandidate[]> {
    const rows = this.rows(table);
    const refund = rows.get(refundId);
    if (!refund) return { ok: false, issues: [{ message: errorNotFound(refundId) }] };
    if (!(refund.original_amount < 0)) return { ok: false, issues: [NOT_A_REFUND] };
    const term = search?.trim();
    const takenBeforeAnyAccount = EXTERNAL_TABLES.includes(table) ? [EXTERNAL] : [];
    const found = rows.list({
      refund: false,
      original_currency: [refund.original_currency],
      date_to: refund.date,
      search: term || undefined,
      ...(!term && refund.account_id !== null && { account_id: [refund.account_id, null, ...takenBeforeAnyAccount] }),
      size: CANDIDATES_READ,
    }).items;
    const taken = new Map<number, number>();
    const linked =
      found.length === 0 ? [] : rows.list({ refund_of_id: found.map((row) => row.id), size: ALL_ROWS }).items;
    for (const other of linked) {
      if (other.id === refundId || other.refund_of_id === null) continue;
      if (other.original_currency !== refund.original_currency) continue;
      taken.set(other.refund_of_id, (taken.get(other.refund_of_id) ?? 0) - other.original_amount);
    }
    const wanted = toCents(-refund.original_amount);
    const left = (row: RefundRow) => row.original_amount - (taken.get(row.id) ?? 0);
    const kept = found
      .filter((row) => term || toCents(left(row)) >= wanted)
      .sort(
        (a, b) =>
          Number(toCents(left(b)) === wanted) - Number(toCents(left(a)) === wanted) ||
          b.date.localeCompare(a.date) ||
          b.id - a.id,
      )
      .slice(0, CANDIDATES_LIMIT);
    const described = this.described(table, kept);
    return { ok: true, data: kept.map((row, index) => ({ ...described[index], remainder: left(row) })) };
  }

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
