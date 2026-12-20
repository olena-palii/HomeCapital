import { linkTables } from '@db';
import type {
  LinkTable,
  ReadRepository,
  ReplacedRecord,
  Relation,
  TransactionStatus,
  TransferDirection,
  transactionRecordsView,
} from '@db';
import { capitalize, errorNotFound, inTransaction } from './core';
import type { Issue, Result, Transact } from './core';
import type { LinkedKind } from './built-in-rules';
import { FEE_COLUMNS, FEE_RECORD_TABLES, linkOf } from './fee-links';
import type { FeeLink, FeeRecordTable } from './fee-links';
import type { FeeService } from './fees';
import { REFUND_TABLES } from './refunds';
import type { RefundService, RefundTable } from './refunds';
import type { AccountService } from './accounts';
import type { CategoryService } from './categories';
import type { CommissionService } from './commissions';
import type { CryptoCurrencyService } from './crypto-currencies';
import type { CryptoInvestmentService } from './crypto-investments';
import type { DebtRecordService } from './debt-records';
import type { DividendService } from './dividends';
import type { ExpenseService } from './expenses';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeService } from './incomes';
import type { InvestmentService } from './investments';
import { STOCK_LABEL } from './stocks';
import type { StockService } from './stocks';
import type { TaxService } from './taxes';
import type { TransactionChange, TransactionDto, TransactionService } from './transactions';
import type { TransferService } from './transfers';

export type { LinkTable, TransactionStatus, TransferDirection };

export type TransactionRecordRow = (typeof transactionRecordsView)['$inferSelect'];

export type LinkedRecord = {
  table: LinkTable;
  id: number;
  direction?: TransferDirection;
  original_amount: number;
  adds: number;
  description: string | null;
  label: string;
  created_at: number;
  updated_at: number | null;
  splittable: boolean;
};

export type TransactionRecords = {
  status: TransactionStatus;
  amount: number;
  currency: string;
  linked: number;
  remainder: number;
  records: LinkedRecord[];
};

export type RecordMatch = {
  table: LinkTable;
  values: Partial<
    Record<
      'category_id' | 'income_category_id' | 'tax_type' | 'tax_base' | 'commission_type' | 'transfer_type',
      string | number | null
    >
  >;
  targets: number[];
};

export type DependentRecord = {
  of: number;
  table: LinkTable;
  record_id: number;
  transaction_id: number;
};

export type RecordTransaction = {
  id: number;
  status: TransactionStatus;
  bank_description: string | null;
  bank_counterparty: string | null;
  bank_original_amount: number | null;
  bank_original_currency: string | null;
};

export type LinkServices = {
  expenses: ExpenseService;
  incomes: IncomeService;
  taxes: TaxService;
  commissions: CommissionService;
  dividends: DividendService;
  transfers: TransferService;
  investments: InvestmentService;
  crypto_investments: CryptoInvestmentService;
  debt_records: DebtRecordService;
};

export type LinkLabels = {
  categories: CategoryService;
  incomeCategories: IncomeCategoryService;
  stocks: StockService;
  cryptoCurrencies: CryptoCurrencyService;
  accounts: AccountService;
};

export const errorTransactionIgnored = 'Transaction is ignored';
export const errorTransactionApproved = 'Transaction is approved';
export const errorExternalRecord = 'External record has no transaction';
export const errorNotFree = 'The other transaction is no longer free';
export const errorApproveFirst = 'Approve the operation first';
export const errorNotFit = 'The other transaction does not fit';
export const errorNoTransaction = 'Record has no transaction';
export const errorRefundFollows = 'Refund follows its original';
export const errorNotSplit = 'Record cannot be split';
export const errorSplitPositive = 'Must be greater than 0';
export const errorSplitLess = (amount: number) => `Must be less than ${amount.toFixed(2)}`;

export const SPLIT_TABLES = ['expenses', 'incomes', 'taxes'] as const;
export type SplitTable = (typeof SPLIT_TABLES)[number];

const NOT_SPLIT: readonly string[] = [
  'id',
  'transaction_id',
  'refund_of_id',
  'created_at',
  'updated_at',
  ...FEE_COLUMNS,
];

const LINKED_TARGETS: Record<Exclude<LinkedKind, 'transfer'>, readonly string[]> = {
  refund: ['expenses'],
  commission: FEE_RECORD_TABLES,
  tax: ['dividends', 'incomes'],
};

type TradeTable = 'investments' | 'crypto_investments';

const TRADE_INSTITUTIONS: Record<TradeTable, string> = { investments: 'broker_id', crypto_investments: 'exchange_id' };

const SIGNS: Record<Exclude<LinkTable, 'transfers' | TradeTable | 'debt_records'>, 1 | -1> = {
  expenses: -1,
  incomes: 1,
  taxes: -1,
  commissions: -1,
  dividends: 1,
};

const SIDES = {
  outgoing: {
    account_id: 'from_account_id',
    date: 'sent_date',
    original_amount: 'sent_amount',
    original_currency: 'sent_currency',
    transaction_id: 'sent_transaction_id',
  },
  incoming: {
    account_id: 'to_account_id',
    date: 'received_date',
    original_amount: 'received_amount',
    original_currency: 'received_currency',
    transaction_id: 'received_transaction_id',
  },
} as const;

const NOT_REMADE = ['id', 'created_at', 'updated_at', 'origin', 'transaction_id', 'refund_of_id', ...FEE_COLUMNS];

const withoutNegativeZero = (value: number) => value || 0;

const round2 = (amount: number) => withoutNegativeZero(Math.round(amount * 100) / 100);

const EXTERNAL_TABLES: readonly LinkTable[] = ['taxes', 'commissions'];

const isMoved = ({ before, after }: TransactionChange) =>
  (['date', 'original_amount', 'original_currency', 'account_id'] as const).some((key) => before[key] !== after[key]);

export class TransactionLinkService {
  constructor(
    private readonly services: LinkServices,
    private readonly transactions: TransactionService,
    private readonly linked: ReadRepository<TransactionRecordRow>,
    private readonly labels: LinkLabels,
    private readonly refunds: RefundService,
    private readonly fees: FeeService,
    private readonly transact: Transact,
  ) {
    transactions.onDeleting((ids) => this.runFollowingWrite(ids, () => this.deleteRecordsOf(ids)));
    transactions.onChanged((changes) => {
      const moved = changes.filter(isMoved);
      if (moved.length > 0)
        this.runFollowingWrite(
          moved.map(({ after }) => after.id),
          () => this.follow(moved),
        );
    });
    transactions.setRecordsSource({ counts: (ids) => this.countsOf(ids), added: (ids) => this.recordsOf(ids) });
  }

  private runFollowingWrite: (transactionIds: number[], write: () => void) => void = (_ids, write) => write();

  setFollowing(run: (transactionIds: number[], write: () => void) => void): void {
    this.runFollowingWrite = run;
  }

  private readonly createdListeners: ((transactionId: number) => void)[] = [];

  onCreated(listener: (transactionId: number) => void): void {
    this.createdListeners.push(listener);
  }

  recordsOf(ids: number[]): TransactionRecordRow[] {
    if (ids.length === 0) return [];
    return this.linked.export({
      selection: { oneOf: [{ column: 'transaction_id', values: ids }] },
      sort: [
        { column: 'created_at', order: 'asc' },
        { column: 'id', order: 'asc' },
      ],
    });
  }

  private countsOf(ids: number[]): Relation[] {
    return this.countsPerTable(this.recordsOf(ids));
  }

  countsPerTable(rows: TransactionRecordRow[]): Relation[] {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const table = row.table === 'transfers' ? 'transfer_sides' : row.table;
      counts.set(table, (counts.get(table) ?? 0) + 1);
    }
    return [...counts]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([table, count]) => ({ table, count, currencies: [] }));
  }

  private deleteRecordsOf(ids: number[]): void {
    this.deleteRecords(this.recordsOf(ids));
  }

  dependentsOf(rows: TransactionRecordRow[]): DependentRecord[] {
    const out: DependentRecord[] = [];
    for (const table of new Set(rows.map((row) => row.table))) {
      const own = rows.filter((row) => row.table === table);
      const rowIdsByRecord = new Map<number, number[]>();
      for (const row of own) rowIdsByRecord.set(row.record_id, [...(rowIdsByRecord.get(row.record_id) ?? []), row.id]);
      const ids = [...rowIdsByRecord.keys()];
      const add = (record: number, dependent: Omit<DependentRecord, 'of'>) => {
        for (const of of rowIdsByRecord.get(record) ?? []) out.push({ of, ...dependent });
      };
      if ((REFUND_TABLES as readonly string[]).includes(table))
        for (const refund of this.refunds.refundsOf(table as RefundTable, ids))
          add(refund.of, { table, record_id: refund.id, transaction_id: refund.transaction_id });
      if ((FEE_RECORD_TABLES as readonly string[]).includes(table))
        for (const fee of this.fees.chargedOn(table as FeeRecordTable, ids))
          add(fee.of, { table: fee.kind, record_id: fee.id, transaction_id: fee.transaction_id });
      if (table !== 'transfers') continue;
      const sides = this.linked.export({
        selection: { filter: { table }, oneOf: [{ column: 'record_id', values: ids }] },
        sort: [],
      });
      for (const side of sides)
        for (const of of rowIdsByRecord.get(side.record_id) ?? [])
          if (of !== side.id) out.push({ of, table, record_id: side.record_id, transaction_id: side.transaction_id });
    }
    return out;
  }

  deleteRecords(rows: TransactionRecordRow[]): void {
    for (const row of rows) {
      const result =
        row.table === 'transfers'
          ? this.services.transfers.removeSide(row.record_id, row.direction as TransferDirection)
          : this.services[row.table].delete(row.record_id);
      if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    }
  }

  snapshotOf(row: TransactionRecordRow): Omit<ReplacedRecord, 'items'> {
    if (row.table === 'transfers') {
      const transfer = this.services.transfers.get(row.record_id) as unknown as Record<string, unknown> | null;
      const side = SIDES[row.direction as TransferDirection];
      return {
        table: row.table,
        values: {
          type: transfer?.type,
          description: transfer?.description ?? null,
          [side.original_amount]: transfer?.[side.original_amount],
        },
        direction: row.direction,
        link: null,
      };
    }
    const stored = ((this.services[row.table].get as (id: number) => unknown)(row.record_id) ?? {}) as Record<
      string,
      unknown
    >;
    const values = Object.fromEntries(Object.entries(stored).filter(([key]) => !NOT_REMADE.includes(key)));
    const refund = typeof stored.refund_of_id === 'number' ? { table: row.table, id: stored.refund_of_id } : null;
    const fee = linkOf(stored);
    return { table: row.table, values, direction: null, link: refund ?? fee };
  }

  remake(transactionId: number, record: Omit<ReplacedRecord, 'items'>): TransactionRecordRow {
    const made = this.create(transactionId, record.table, record.values);
    if (!made.ok) throw new Error(made.issues.map((issue) => issue.message).join('; '));
    const { link } = record;
    if (link?.table === 'expenses' && this.services.expenses.get(link.id))
      this.refunds.link('expenses', made.data.id, link.id);
    else if (link && (FEE_RECORD_TABLES as readonly string[]).includes(link.table)) {
      const kind = record.table === 'commissions' ? 'commissions' : 'taxes';
      if ((this.services[link.table].get as (id: number) => unknown)(link.id))
        this.fees.link(kind, [made.data.id], link.table as FeeRecordTable, link.id);
    }
    const [row] = this.recordsOf([transactionId]).filter(
      (each) => each.table === record.table && each.record_id === made.data.id,
    );
    return row;
  }

  private follow(changes: TransactionChange[]): void {
    for (const { before, after } of changes) {
      const rows = this.recordsOf([after.id]);
      const whole = rows.length === 1 && round2(rows[0].adds) === round2(before.original_amount);
      const wholeWithSignKept = whole && Math.sign(after.original_amount) === Math.sign(before.original_amount);
      for (const row of rows) {
        const result =
          row.table === 'debt_records'
            ? this.services.debt_records.follow(row.record_id, {
                date: after.date,
                original_currency: after.original_currency,
                account_id: after.account_id,
                ...(wholeWithSignKept && { original_amount: Math.abs(after.original_amount) }),
              })
            : isTradeTable(row.table)
              ? this.services[row.table].follow(row.record_id, {
                  date: after.date,
                  original_currency: after.original_currency,
                  ...this.institutionOf(row.table, after.account_id),
                  ...(wholeWithSignKept && { original_amount: Math.abs(after.original_amount) }),
                })
              : row.table === 'transfers'
                ? this.services.transfers.follow(
                    row.record_id,
                    this.sideValues(row.direction as TransferDirection, after, whole),
                  )
                : (this.services[row.table].follow as (id: number, values: Record<string, unknown>) => Result<unknown>)(
                    row.record_id,
                    {
                      date: after.date,
                      original_currency: after.original_currency,
                      account_id: after.account_id,
                      ...(whole && { original_amount: round2(SIGNS[row.table] * after.original_amount) }),
                    },
                  );
        if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
      }
    }
  }

  private sideValues(direction: TransferDirection, after: TransactionDto, whole: boolean): Record<string, unknown> {
    const side = SIDES[direction];
    return {
      [side.date]: after.date,
      [side.original_currency]: after.original_currency,
      [side.account_id]: after.account_id,
      ...(whole && { [side.original_amount]: Math.abs(after.original_amount) }),
    };
  }

  defaults(transactionId: number, table: LinkTable): Result<Record<string, unknown>> {
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return notFound(transactionId);
    const remainder = round2(transaction.original_amount - transaction.linked_amount);
    const own = {
      date: transaction.date,
      original_currency: transaction.original_currency,
      account_id: transaction.account_id,
    };
    if (table === 'transfers') {
      const side = SIDES[sideOf(remainder)];
      return {
        ok: true,
        data: {
          [side.account_id]: own.account_id,
          [side.date]: own.date,
          [side.original_currency]: own.original_currency,
          [side.original_amount]: Math.abs(remainder),
        },
      };
    }
    if (table === 'debt_records')
      return {
        ok: true,
        data: { ...own, original_amount: Math.abs(remainder), direction: remainder < 0 ? 'lent' : 'borrowed' },
      };
    if (isTradeTable(table))
      return {
        ok: true,
        data: {
          date: own.date,
          original_currency: own.original_currency,
          ...this.tradeValues(table, own.account_id, remainder),
          original_amount: Math.abs(remainder),
          ...(transaction.bank_quantity !== null && { quantity: Math.abs(transaction.bank_quantity) }),
          ...this.assetOf(table, transaction.bank_asset),
        },
      };
    return {
      ok: true,
      data: {
        ...own,
        ...this.ownValues(table, own.account_id),
        original_amount: round2(SIGNS[table] * remainder),
        ...(table === 'dividends' && this.assetOf(table, transaction.bank_asset)),
      },
    };
  }

  create(transactionId: number, table: LinkTable, input: Record<string, unknown>): Result<{ id: number }> {
    const made = this.make(transactionId, table, input);
    if (made.ok) for (const listener of this.createdListeners) listener(transactionId);
    return made;
  }

  split(table: SplitTable, id: number, values: Record<string, unknown>): Result<{ id: number }> {
    if (!isSplitTable(table)) return failed(errorNotSplit);
    const record = this.services[table].get(id);
    if (!record) return notFound(id);
    if (record.transaction_id === null) return failed(errorNoTransaction);
    if (record.refund_of_id !== null) return failed(errorRefundFollows);
    const transactionId = record.transaction_id;
    const input = Object.fromEntries(Object.entries(values).filter(([key]) => !NOT_SPLIT.includes(key)));
    const made = inTransaction<{ id: number }>(this.transact, () => {
      const created = this.make(transactionId, table, input, { split: true });
      if (!created.ok) return created;
      const amountAsStored = this.services[table].get(created.data.id)?.original_amount ?? 0;
      const whole = round2(Math.abs(record.original_amount));
      const part = round2(amountAsStored * Math.sign(record.original_amount));
      if (part <= 0) return amountFailed(errorSplitPositive);
      if (part >= whole) return amountFailed(errorSplitLess(whole));
      const rest = (this.services[table].update as (id: number, patch: Record<string, unknown>) => Result<unknown>)(
        id,
        { original_amount: round2(record.original_amount - amountAsStored) },
      );
      return rest.ok ? created : { ok: false, issues: rest.issues };
    });
    if (made.ok) for (const listener of this.createdListeners) listener(transactionId);
    return made;
  }

  private make(
    transactionId: number,
    table: LinkTable,
    input: Record<string, unknown>,
    { split = false } = {},
  ): Result<{ id: number }> {
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return notFound(transactionId);
    if (transaction.status === 'ignored') return failed(errorTransactionIgnored);
    if (transaction.status === 'approved' && !split) return failed(errorTransactionApproved);
    if (EXTERNAL_TABLES.includes(table) && input.external === true) return failed(errorExternalRecord);
    const own = {
      date: transaction.date,
      original_currency: transaction.original_currency,
      account_id: transaction.account_id,
    };
    if (isTradeTable(table)) {
      const values = {
        ...input,
        date: own.date,
        original_currency: own.original_currency,
        ...this.tradeValues(table, own.account_id, round2(transaction.original_amount - transaction.linked_amount)),
        transaction_id: transactionId,
      };
      const result = (this.services[table].create as (input: Record<string, unknown>) => Result<{ id: number }>)(
        values,
      );
      return result.ok ? { ok: true, data: { id: result.data.id } } : result;
    }
    if (table === 'debt_records') {
      const remainder = round2(transaction.original_amount - transaction.linked_amount);
      const result = this.services.debt_records.make(
        {
          ...input,
          original_amount: input.original_amount ?? Math.abs(remainder),
          ...own,
          transaction_id: transactionId,
        },
        { moneyIn: transaction.original_amount > 0, bankDescription: transaction.bank_description },
      );
      return result.ok ? { ok: true, data: { id: result.data.id } } : result;
    }
    if (table === 'transfers') {
      const side = SIDES[sideOf(round2(transaction.original_amount - transaction.linked_amount))];
      const result = this.services.transfers.create({
        ...input,
        [side.account_id]: own.account_id,
        [side.date]: own.date,
        [side.original_currency]: own.original_currency,
        [side.transaction_id]: transactionId,
      });
      return result.ok ? { ok: true, data: { id: result.data.id } } : result;
    }
    const values = { ...input, ...own, ...this.ownValues(table, own.account_id), transaction_id: transactionId };
    const result = (this.services[table].create as (input: Record<string, unknown>) => Result<{ id: number }>)(values);
    return result.ok ? { ok: true, data: { id: result.data.id } } : result;
  }

  createLinked(
    transactionId: number,
    kind: LinkedKind,
    targetId: number,
    values: Record<string, unknown> = {},
  ): Result<{ status: TransactionStatus }> {
    return inTransaction(this.transact, () => {
      const done =
        kind === 'transfer'
          ? this.linkTransfer(transactionId, targetId)
          : this.linkTo(transactionId, kind, targetId, values);
      if (!done.ok) return done;
      return { ok: true, data: { status: this.transactions.statusOf(transactionId)?.status ?? 'pending' } };
    });
  }

  private linkTransfer(transactionId: number, targetId: number): Result<unknown> {
    const target = this.transactions.statusOf(targetId);
    if (!target) return notFound(targetId);
    const records = this.recordsOf([targetId]);
    const oneSide =
      target.status === 'approved' &&
      records.length === 1 &&
      records[0].table === 'transfers' &&
      this.oneSided(records[0].record_id);
    if (!oneSide && (target.status !== 'pending' || records.length > 0)) return failed(errorNotFree);
    const own = this.sideOf(transactionId);
    if (!own.ok) return own;
    const other = oneSide ? { ok: true as const, data: { id: records[0].record_id } } : this.sideOf(targetId);
    if (!other.ok) return other;
    return this.services.transfers.merge(own.data.id, other.data.id);
  }

  private oneSided(transferId: number): boolean {
    const transfer = this.services.transfers.get(transferId);
    return transfer !== null && (transfer.outgoing_id === null || transfer.incoming_id === null);
  }

  private sideOf(transactionId: number): Result<{ id: number }> {
    const defaults = this.defaults(transactionId, 'transfers');
    if (!defaults.ok) return defaults;
    return this.create(transactionId, 'transfers', { ...defaults.data, type: 'transfer' });
  }

  private linkTo(
    transactionId: number,
    kind: Exclude<LinkedKind, 'transfer'>,
    targetId: number,
    values: Record<string, unknown>,
  ): Result<unknown> {
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return notFound(transactionId);
    const target = this.transactions.statusOf(targetId);
    if (!target) return notFound(targetId);
    const records = this.recordsOf([targetId]);
    if (target.status === 'pending' && records.length === 0) return failed(errorApproveFirst);
    const [record] = records;
    if (target.status !== 'approved' || records.length !== 1 || !LINKED_TARGETS[kind].includes(record.table))
      return failed(errorNotFit);
    if (kind === 'refund') {
      const expense = this.services.expenses.get(record.record_id);
      if (!expense || expense.original_amount <= 0) return failed(errorNotFit);
      const refundedInItsCurrency = this.services.expenses
        .list({ refund_of_id: [expense.id], size: Number.MAX_SAFE_INTEGER })
        .items.filter((row) => row.original_currency === expense.original_currency && row.original_amount < 0)
        .reduce((sum, row) => sum - row.original_amount, 0);
      const leftOfPurchase = round2(expense.original_amount - refundedInItsCurrency);
      if (leftOfPurchase < round2(Math.abs(transaction.original_amount))) return failed(errorNotFit);
      const defaults = this.defaults(transactionId, 'expenses');
      if (!defaults.ok) return defaults;
      const refund = this.create(transactionId, 'expenses', { ...defaults.data, category_id: expense.category_id });
      if (!refund.ok) return refund;
      return this.refunds.link('expenses', refund.data.id, expense.id);
    }
    const table = kind === 'commission' ? 'commissions' : 'taxes';
    const defaults = this.defaults(transactionId, table);
    if (!defaults.ok) return defaults;
    const fee = this.create(transactionId, table, { ...defaults.data, ...values, withheld: true });
    if (!fee.ok) return fee;
    return this.fees.link(table, [fee.data.id], record.table as FeeRecordTable, record.record_id);
  }

  oneRecords(ids: number[]): Map<number, { status: TransactionStatus; record: { table: string; id: number } | null }> {
    const byTransaction = new Map<number, TransactionRecordRow[]>();
    for (const row of this.recordsOf(ids)) {
      const own = byTransaction.get(row.transaction_id);
      if (own) own.push(row);
      else byTransaction.set(row.transaction_id, [row]);
    }
    return new Map(
      this.transactions.statusesOf(ids).map(({ id, status }) => {
        const own = byTransaction.get(id) ?? [];
        const one = status === 'approved' && own.length === 1 ? { table: own[0].table, id: own[0].record_id } : null;
        return [id, { status, record: one }];
      }),
    );
  }

  recordMatches(ids: number[]): Map<number, RecordMatch> {
    const byTransaction = new Map<number, TransactionRecordRow[]>();
    for (const row of this.recordsOf(ids))
      byTransaction.set(row.transaction_id, [...(byTransaction.get(row.transaction_id) ?? []), row]);
    const out = new Map<number, RecordMatch>();
    const transactionsOf = (table: LinkTable, recordId: number) =>
      this.linked.find({ table, record_id: recordId }).map((row) => row.transaction_id);
    const feeTargets = (fee: Partial<FeeLink> | null) => {
      const link = fee && linkOf(fee);
      return link ? transactionsOf(link.table, link.id) : [];
    };
    for (const [id, rows] of byTransaction) {
      if (rows.length !== 1) continue;
      const [row] = rows;
      const values: RecordMatch['values'] = {};
      let targets: number[] = [];
      if (row.table === 'expenses') {
        const expense = this.services.expenses.get(row.record_id);
        values.category_id = expense?.category_id ?? null;
        if (expense?.refund_of_id != null) targets = transactionsOf('expenses', expense.refund_of_id);
      } else if (row.table === 'incomes') {
        values.income_category_id = this.services.incomes.get(row.record_id)?.category_id ?? null;
      } else if (row.table === 'taxes') {
        const tax = this.services.taxes.get(row.record_id);
        values.tax_type = tax?.type ?? null;
        values.tax_base = tax?.base ?? null;
        targets = feeTargets(tax);
      } else if (row.table === 'commissions') {
        const commission = this.services.commissions.get(row.record_id);
        values.commission_type = commission?.type ?? null;
        targets = feeTargets(commission);
      } else if (row.table === 'transfers') {
        values.transfer_type = this.services.transfers.get(row.record_id)?.type ?? null;
        targets = transactionsOf('transfers', row.record_id).filter((each) => each !== id);
      }
      out.set(id, { table: row.table, values, targets });
    }
    return out;
  }

  records(transactionId: number): Result<TransactionRecords> {
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return notFound(transactionId);
    const rows = this.linked
      .find({ transaction_id: transactionId })
      .sort(
        (a, b) =>
          a.created_at - b.created_at ||
          linkTables.indexOf(a.table) - linkTables.indexOf(b.table) ||
          a.record_id - b.record_id,
      );
    const labels = this.labelsOf(rows);
    return {
      ok: true,
      data: {
        status: this.shownStatusOf(transaction),
        amount: transaction.original_amount,
        currency: transaction.original_currency,
        linked: round2(transaction.linked_amount),
        remainder: round2(transaction.original_amount - transaction.linked_amount),
        records: rows.map((row, index) => ({
          table: row.table,
          id: row.record_id,
          ...(row.direction ? { direction: row.direction } : {}),
          original_amount: row.original_amount,
          adds: row.adds,
          description: row.description,
          label: labels[index],
          created_at: row.created_at,
          updated_at: row.updated_at,
          splittable: this.splittable(row),
        })),
      },
    };
  }

  of(table: LinkTable, recordId: number, direction?: TransferDirection): RecordTransaction | null {
    const rows = this.linked
      .find({ table, record_id: recordId })
      .filter((row) => direction === undefined || row.direction === direction)
      .sort((a, b) => (a.direction === 'outgoing' ? -1 : 0) - (b.direction === 'outgoing' ? -1 : 0));
    const transaction = rows.length > 0 ? this.transactions.statusOf(rows[0].transaction_id) : null;
    if (!transaction) return null;
    return {
      id: transaction.id,
      status: this.shownStatusOf(transaction),
      bank_description: transaction.bank_description,
      bank_counterparty: transaction.bank_counterparty,
      bank_original_amount: transaction.bank_original_amount,
      bank_original_currency: transaction.bank_original_currency,
    };
  }

  private splittable(row: TransactionRecordRow): boolean {
    if (!isSplitTable(row.table)) return false;
    return this.services[row.table].get(row.record_id)?.refund_of_id === null;
  }

  private shownStatusOf({ id, status }: { id: number; status: TransactionStatus }): TransactionStatus {
    return this.transactions.shownStatuses([id]).get(id)?.status ?? status;
  }

  private tradeValues(table: TradeTable, accountId: number, remainder: number): Record<string, unknown> {
    return { ...this.institutionOf(table, accountId), operation: remainder < 0 ? 'buy' : 'sell' };
  }

  private institutionOf(table: TradeTable, accountId: number): Record<string, unknown> {
    const account = this.labels.accounts.get(accountId);
    return account ? { [TRADE_INSTITUTIONS[table]]: account.institution_id } : {};
  }

  private assetOf(table: TradeTable | 'dividends', asset: string | null): Record<string, unknown> {
    const written = asset?.trim();
    if (!written) return {};
    if (table === 'crypto_investments')
      return { asset: this.labels.cryptoCurrencies.findByCode(written)?.code ?? written };
    return { stock: this.labels.stocks.findByTicker(written)?.ticker ?? written };
  }

  private ownValues(table: LinkTable, accountId: number): Record<string, unknown> {
    if (table !== 'dividends') return {};
    const account = this.labels.accounts.get(accountId);
    return account ? { broker_id: account.institution_id } : {};
  }

  private labelsOf(rows: TransactionRecordRow[]): string[] {
    const { categories, incomeCategories, stocks, accounts } = this.labels;
    const cache = new Map<string, Map<number, string>>();
    const names = (key: string, read: () => Map<number, string>) => {
      if (!cache.has(key)) cache.set(key, read());
      return cache.get(key) as Map<number, string>;
    };
    return rows.map((row) => {
      switch (row.table) {
        case 'investments': {
          const investment = this.services.investments.get(row.record_id);
          return names('stocks', () => stocks.labelsBy(STOCK_LABEL)).get(investment?.stock_id ?? 0) ?? '';
        }
        case 'crypto_investments':
          return this.services.crypto_investments.get(row.record_id)?.asset ?? '';
        case 'expenses': {
          const expense = this.services.expenses.get(row.record_id);
          return names('categories', () => categories.labelsBy('name')).get(expense?.category_id ?? 0) ?? '';
        }
        case 'incomes': {
          const income = this.services.incomes.get(row.record_id);
          return names('incomeCategories', () => incomeCategories.labelsBy('name')).get(income?.category_id ?? 0) ?? '';
        }
        case 'dividends': {
          const dividend = this.services.dividends.get(row.record_id);
          return names('stocks', () => stocks.labelsBy(STOCK_LABEL)).get(dividend?.stock_id ?? 0) ?? '';
        }
        case 'debt_records':
          return this.services.debt_records.labelOf(row.record_id);
        case 'taxes':
          return capitalize(this.services.taxes.get(row.record_id)?.type ?? '');
        case 'commissions':
          return capitalize(this.services.commissions.get(row.record_id)?.type ?? '');
        case 'transfers': {
          const transfer = this.services.transfers.get(row.record_id);
          if (!transfer) return '';
          const other = row.direction === 'outgoing' ? transfer.to_account_id : transfer.from_account_id;
          const label =
            other === null
              ? undefined
              : names('accounts', () => new Map(accounts.choices().map((choice) => [choice.id, choice.label]))).get(
                  other,
                );
          return label ?? capitalize(transfer.type);
        }
      }
    });
  }
}

function isSplitTable(table: LinkTable): table is SplitTable {
  return (SPLIT_TABLES as readonly string[]).includes(table);
}

function isTradeTable(table: LinkTable): table is TradeTable {
  return table === 'investments' || table === 'crypto_investments';
}

function sideOf(remainder: number): TransferDirection {
  return remainder < 0 ? 'outgoing' : 'incoming';
}

function notFound<T>(id: number): Result<T> {
  return { ok: false, issues: [{ message: errorNotFound(id) }] };
}

function amountFailed<T>(message: string): Result<T> {
  return { ok: false, issues: [{ field: 'original_amount', message }] };
}

function failed<T>(message: string): Result<T> {
  const issue: Issue = { message };
  return { ok: false, issues: [issue] };
}
