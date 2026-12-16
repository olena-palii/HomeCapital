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

/** A row of the view `transaction_records`: a record made of a transaction and what it adds to it. */
export type TransactionRecordRow = (typeof transactionRecordsView)['$inferSelect'];

/** A record made of a transaction, as its details list it. */
export type LinkedRecord = {
  table: LinkTable;
  /** The id of the record; of the transfer for a side. */
  id: number;
  direction?: TransferDirection;
  /** As its table stores it. */
  original_amount: number;
  /** What it adds to the transaction, signed. */
  adds: number;
  description: string | null;
  /** The category, the type, the stock, or the other account of a transfer. */
  label: string;
  /** When it was made. */
  created_at: number;
  /** The time of its last write; of a side, the later one of the side and its transfer. None before any. */
  updated_at: number | null;
  /** Whether a part may be split off it: an expense, an income, or a tax that is not a linked refund. */
  splittable: boolean;
};

/** The records of a transaction, with its status and what is left of its amount. */
export type TransactionRecords = {
  status: TransactionStatus;
  amount: number;
  currency: string;
  /** What the records add up to, signed. */
  linked: number;
  /** `amount - linked`. */
  remainder: number;
  records: LinkedRecord[];
};

/** The one record of a transaction, as a match of a rule names it. */
export type RecordMatch = {
  table: LinkTable;
  /** The values a result of a rule gives a record of its table, by the names of the result. */
  values: Partial<
    Record<
      'category_id' | 'income_category_id' | 'tax_type' | 'tax_base' | 'commission_type' | 'transfer_type',
      string | number | null
    >
  >;
  /** The transactions it is linked to. */
  targets: number[];
};

/** A record made of a transaction that goes with another one: its refund, its fee, or the other side of its transfer. */
export type DependentRecord = {
  /** The `id` in `transaction_records` of the record it goes with. */
  of: number;
  table: LinkTable;
  record_id: number;
  transaction_id: number;
};

/** The transaction of a record, for its details and for opening it on Reconciliation. */
export type RecordTransaction = {
  id: number;
  status: TransactionStatus;
  bank_description: string | null;
  bank_counterparty: string | null;
  bank_original_amount: number | null;
  bank_original_currency: string | null;
};

/** The services of the tables whose records are made of a transaction. */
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

/** What names the records of the nine tables. */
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

/** The tables whose records are split. */
export const SPLIT_TABLES = ['expenses', 'incomes', 'taxes'] as const;
export type SplitTable = (typeof SPLIT_TABLES)[number];

/** The values of a record that a part split off it does not take: who it is and what it is linked to. */
const NOT_SPLIT: readonly string[] = [
  'id',
  'transaction_id',
  'refund_of_id',
  'created_at',
  'updated_at',
  ...FEE_COLUMNS,
];

/** The tables a record of the target of each linked kind may be of, as the built-in rules say. */
const LINKED_TARGETS: Record<Exclude<LinkedKind, 'transfer'>, readonly string[]> = {
  refund: ['expenses'],
  commission: FEE_RECORD_TABLES,
  tax: ['dividends', 'incomes'],
};

/** The tables of trades: a buy adds minus its amount to its transaction, a sale adds its amount. */
type TradeTable = 'investments' | 'crypto_investments';

/** The field of a trade that holds its broker or its exchange: the institution of the account of its transaction. */
const TRADE_INSTITUTIONS: Record<TradeTable, string> = { investments: 'broker_id', crypto_investments: 'exchange_id' };

/**
 * What a record of each table adds to its transaction, by the sign of its amount; a side of a transfer by its
 * direction, and a trade by its operation.
 */
const SIGNS: Record<Exclude<LinkTable, 'transfers' | TradeTable | 'debt_records'>, 1 | -1> = {
  expenses: -1,
  incomes: 1,
  taxes: -1,
  commissions: -1,
  dividends: 1,
};

/** The columns of a transfer that hold the values of a side, by its direction. */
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

/** The columns of a record that `remake` does not take from what it was: what the database and the link set. */
const NOT_REMADE = ['id', 'created_at', 'updated_at', 'origin', 'transaction_id', 'refund_of_id', ...FEE_COLUMNS];

/** An amount rounded to two decimals; never -0. */
const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

/** The tables with an External record: taken before the money reached any account. */
const EXTERNAL_TABLES: readonly LinkTable[] = ['taxes', 'commissions'];

/** Whether a change of a transaction is of a value its records have too. */
const isMoved = ({ before, after }: TransactionChange) =>
  (['date', 'original_amount', 'original_currency', 'account_id'] as const).some((key) => before[key] !== after[key]);

/**
 * The links of records to the transactions they were made of, across the six tables. The rules of a linked record
 * live in the service of each table; this is the one place that works across the tables, and the only one that
 * writes `transaction_id`, always through the service of the table.
 */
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
    transactions.onDeleting((ids) => this.following(ids, () => this.deleteRecordsOf(ids)));
    transactions.onChanged((changes) => {
      const moved = changes.filter(isMoved);
      if (moved.length > 0)
        this.following(
          moved.map(({ after }) => after.id),
          () => this.follow(moved),
        );
    });
    transactions.setRecordsSource({ counts: (ids) => this.countsOf(ids), added: (ids) => this.recordsOf(ids) });
  }

  /** Runs the write of the records that follow their transactions, changed or about to be deleted. */
  private following: (transactionIds: number[], write: () => void) => void = (_ids, write) => write();

  /**
   * Sets what runs the write of records that follow their transactions, changed or about to be deleted:
   * `ApprovalService`, which sets it, does not take it for an edit of the user.
   * @param run - given the transactions and the write, which it must call.
   */
  setFollowing(run: (transactionIds: number[], write: () => void) => void): void {
    this.following = run;
  }

  /** Called after a record was made of a transaction. */
  private readonly createdListeners: ((transactionId: number) => void)[] = [];

  /**
   * Adds a listener that is told of every transaction a record was made of.
   * @param listener - called with the transaction.
   */
  onCreated(listener: (transactionId: number) => void): void {
    this.createdListeners.push(listener);
  }

  /** The records made of transactions, oldest first. Not listed in `methods`: `ApprovalService` reads them. */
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

  /**
   * How many records the transactions have, per table: a side of a transfer is counted in `transfer_sides`.
   * @param ids - the transactions.
   * @returns one entry per table that has any, A to Z.
   */
  private countsOf(ids: number[]): Relation[] {
    return this.countsPerTable(this.recordsOf(ids));
  }

  /**
   * How many records there are per table: a side of a transfer is counted in `transfer_sides`.
   * @param rows - rows of `transaction_records`.
   * @returns one entry per table that has any, A to Z.
   */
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

  /**
   * Deletes the records of transactions that are about to be deleted, each as its own table deletes a record. A
   * side of a transfer with two sides is removed, and the transfer stays with its other side.
   * @param ids - the transactions.
   * @throws Error when a record cannot be deleted: the delete of the transactions is undone.
   */
  private deleteRecordsOf(ids: number[]): void {
    this.deleteRecords(this.recordsOf(ids));
  }

  /**
   * The records made of transactions that go with records as they are linked now: the refunds and the fees of each,
   * and the other side of a transfer. Not listed in `methods`.
   * @param rows - rows of `transaction_records`.
   */
  dependentsOf(rows: TransactionRecordRow[]): DependentRecord[] {
    const out: DependentRecord[] = [];
    for (const table of new Set(rows.map((row) => row.table))) {
      const own = rows.filter((row) => row.table === table);
      // Two rows of one transfer are its two sides.
      const keys = new Map<number, number[]>();
      for (const row of own) keys.set(row.record_id, [...(keys.get(row.record_id) ?? []), row.id]);
      const ids = [...keys.keys()];
      const add = (record: number, dependent: Omit<DependentRecord, 'of'>) => {
        for (const of of keys.get(record) ?? []) out.push({ of, ...dependent });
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
        for (const of of keys.get(side.record_id) ?? [])
          if (of !== side.id) out.push({ of, table, record_id: side.record_id, transaction_id: side.transaction_id });
    }
    return out;
  }

  /**
   * Deletes records made of transactions, each as its own table deletes a record. A side of a transfer with two
   * sides is removed, and the transfer stays with its other side. Not listed in `methods`: the caller runs it in a
   * database transaction.
   * @param rows - rows of `transaction_records`.
   * @throws Error when a record cannot be deleted.
   */
  deleteRecords(rows: TransactionRecordRow[]): void {
    for (const row of rows) {
      const result =
        row.table === 'transfers'
          ? this.services.transfers.removeSide(row.record_id, row.direction as TransferDirection)
          : this.services[row.table].delete(row.record_id);
      if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    }
  }

  /**
   * What a record is, as `remake` makes it again: the values its table makes it with, the side of a transfer by its
   * type, its description, and its amount, and the record it is linked to. Not listed in `methods`.
   * @param row - a row of `transaction_records`.
   */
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

  /**
   * Makes a record of a transaction again from what `snapshotOf` read of it, linked to its record when that exists.
   * Not listed in `methods`: the caller runs it in a database transaction.
   * @param transactionId - the transaction.
   * @param record - what the record was.
   * @returns the row of the new record in `transaction_records`.
   * @throws Error when a table refuses the record.
   */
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

  /**
   * Makes the records of changed transactions follow them: every record takes the new date, currency, and account,
   * a trade the institution of the account as its broker or exchange; the only record of a transaction that added up
   * to its amount takes the new amount, in the sign of its table. A trade keeps its operation, so it takes the new
   * amount only when the sign of the amount stayed. Other records keep their amounts.
   * @param changes - each transaction before and after, of those `isMoved` names.
   * @throws Error when a record cannot take the values: the change of the transactions is undone.
   */
  private follow(changes: TransactionChange[]): void {
    for (const { before, after } of changes) {
      const rows = this.recordsOf([after.id]);
      const whole = rows.length === 1 && round2(rows[0].adds) === round2(before.original_amount);
      for (const row of rows) {
        const result =
          row.table === 'debt_records'
            ? this.services.debt_records.follow(row.record_id, {
                date: after.date,
                original_currency: after.original_currency,
                account_id: after.account_id,
                // A debt record keeps the sign of its transaction: an amount of the other sign is not one it takes.
                ...(whole &&
                  Math.sign(after.original_amount) === Math.sign(before.original_amount) && {
                    original_amount: Math.abs(after.original_amount),
                  }),
              })
            : isTrade(row.table)
              ? this.services[row.table].follow(row.record_id, {
                  date: after.date,
                  original_currency: after.original_currency,
                  ...this.institutionOf(row.table, after.account_id),
                  // A trade keeps its operation: an amount of the other sign is not one it can take.
                  ...(whole &&
                    Math.sign(after.original_amount) === Math.sign(before.original_amount) && {
                      original_amount: Math.abs(after.original_amount),
                    }),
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

  /** The values of a side that follows a changed transaction; the amount without its sign. */
  private sideValues(direction: TransferDirection, after: TransactionDto, whole: boolean): Record<string, unknown> {
    const side = SIDES[direction];
    return {
      [side.date]: after.date,
      [side.original_currency]: after.original_currency,
      [side.account_id]: after.account_id,
      ...(whole && { [side.original_amount]: Math.abs(after.original_amount) }),
    };
  }

  /**
   * What the dialog of a new record of a table starts with: the date, the currency, and the account of the
   * transaction, and the amount that is left, in the sign of the table. A transfer takes the outgoing side when what
   * is left is below zero, the incoming side otherwise, with the amount without its sign.
   * @param transactionId - the transaction.
   * @param table - the table of the new record.
   * @returns the values, or the not found issue.
   */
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
    // A debt that money out opens is Lent, one that money in opens Borrowed.
    if (table === 'debt_records')
      return {
        ok: true,
        data: { ...own, original_amount: Math.abs(remainder), direction: remainder < 0 ? 'lent' : 'borrowed' },
      };
    if (isTrade(table))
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

  /**
   * Makes a record of a transaction through the service of its table. The date, the currency, and the account of
   * the input are replaced by those of the transaction; the amount is the one of the input. A transfer is linked by
   * the side `defaults` gives it.
   * @param transactionId - the transaction.
   * @param table - the table of the record.
   * @param input - the values of the record.
   * @returns the id of the record (of the transfer for a side), or why it was not made.
   */
  create(transactionId: number, table: LinkTable, input: Record<string, unknown>): Result<{ id: number }> {
    const made = this.make(transactionId, table, input);
    if (made.ok) for (const listener of this.createdListeners) listener(transactionId);
    return made;
  }

  /**
   * Splits a part off an expense, an income, or a tax made of a transaction, in one database transaction: the part is
   * a record of the same transaction and table, made of the values sent, linked to nothing, and its amount is taken
   * off the record split, which keeps everything else. What the records add up to does not change, so the
   * transaction keeps its status.
   * @param table - the table of the record.
   * @param id - the record split.
   * @param values - the values of the part, with `original_amount` as its table stores it: above 0 and below the
   * amount of the record split, in its sign.
   * @returns the id of the part, or why it was not made: nothing is written then.
   */
  split(table: SplitTable, id: number, values: Record<string, unknown>): Result<{ id: number }> {
    if (!isSplit(table)) return failed(errorNotSplit);
    const record = this.services[table].get(id);
    if (!record) return notFound(id);
    if (record.transaction_id === null) return failed(errorNoTransaction);
    if (record.refund_of_id !== null) return failed(errorRefundFollows);
    const transactionId = record.transaction_id;
    const input = Object.fromEntries(Object.entries(values).filter(([key]) => !NOT_SPLIT.includes(key)));
    const made = inTransaction<{ id: number }>(this.transact, () => {
      const created = this.make(transactionId, table, input, { split: true });
      if (!created.ok) return created;
      // The amount as the table took it.
      const amount = this.services[table].get(created.data.id)?.original_amount ?? 0;
      const whole = round2(Math.abs(record.original_amount));
      const part = round2(amount * Math.sign(record.original_amount));
      if (part <= 0) return amountFailed(errorSplitPositive);
      if (part >= whole) return amountFailed(errorSplitLess(whole));
      const rest = (this.services[table].update as (id: number, patch: Record<string, unknown>) => Result<unknown>)(
        id,
        { original_amount: round2(record.original_amount - amount) },
      );
      return rest.ok ? created : { ok: false, issues: rest.issues };
    });
    if (made.ok) for (const listener of this.createdListeners) listener(transactionId);
    return made;
  }

  /** `create`, before its listeners are told; a part split off a record of an approved transaction is made too. */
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
    if (isTrade(table)) {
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

  /**
   * Makes the record of a transaction that a built-in rule links to another transaction, its target, in one database
   * transaction: a side of a transfer of each, the two merged; a refund linked to the expense of the target; or a
   * withholding commission or tax linked to the record of the target. A refusal of a table, of Merge, or of a link is
   * answered as it is, and nothing stays written.
   * @param transactionId - the transaction.
   * @param kind - the built-in rule whose target it is.
   * @param targetId - the other transaction.
   * @param values - of a commission its type, of a tax its type and its base; the defaults of New record otherwise.
   * @returns the status of the transaction after it.
   */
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

  /**
   * Makes a side of a transfer of a transaction and of its target when it is pending, and merges the two; the type
   * follows the rule of Merge. A target that is not pending without records, nor a transfer of one side, is not free.
   */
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

  /** Whether a transfer has one side: a side typed by hand counts as one made of a transaction does. */
  private oneSided(transferId: number): boolean {
    const transfer = this.services.transfers.get(transferId);
    return transfer !== null && (transfer.outgoing_id === null || transfer.incoming_id === null);
  }

  /** Makes one side of a transfer of the whole of what is left of a transaction. */
  private sideOf(transactionId: number): Result<{ id: number }> {
    const defaults = this.defaults(transactionId, 'transfers');
    if (!defaults.ok) return defaults;
    return this.create(transactionId, 'transfers', { ...defaults.data, type: 'transfer' });
  }

  /**
   * Makes a refund, a commission, or a tax of a transaction linked to the one record of its target: an approved
   * target that fits.
   */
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
      // What its refunds in its currency left of the purchase is not below the refund.
      const refunded = this.services.expenses
        .list({ refund_of_id: [expense.id], size: Number.MAX_SAFE_INTEGER })
        .items.filter((row) => row.original_currency === expense.original_currency && row.original_amount < 0)
        .reduce((sum, row) => sum - row.original_amount, 0);
      if (round2(expense.original_amount - refunded) < round2(Math.abs(transaction.original_amount)))
        return failed(errorNotFit);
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

  /**
   * The status of transactions and the one record of each approved one, in one read of each.
   * @param ids - the transactions.
   * @returns by the id of each transaction found: its status, and its record when it is approved by one record.
   */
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

  /**
   * The one record of each transaction as a match of a rule names it: its table, the values of a result of a rule it
   * has, and the transactions it is linked to: of the expense a refund gives back, of the record a withholding fee was
   * charged on, of the other side of a transfer. Not listed in `methods`: `ProposalService` reads it.
   * @param ids - the transactions.
   * @returns by the id of each transaction with exactly one record.
   */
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

  /**
   * The records of a transaction, with its status, what they add up to, and what is left.
   * @param transactionId - the transaction.
   * @returns the records, oldest first and those of one second by table, or the not found issue.
   */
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

  /**
   * The transaction a record was made of.
   * @param table - the table of the record.
   * @param recordId - the record; the transfer for a side.
   * @param direction - the side of a transfer; its outgoing side first, else its incoming one, when not given.
   * @returns the transaction with its status; none for a record without one or an unknown record.
   */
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

  /** Whether a part may be split off a record: an expense, an income, or a tax that is not a linked refund. */
  private splittable(row: TransactionRecordRow): boolean {
    if (!isSplit(row.table)) return false;
    return this.services[row.table].get(row.record_id)?.refund_of_id === null;
  }

  /** The status the pages show of a transaction: pending while a review of it is open. */
  private shownStatusOf({ id, status }: { id: number; status: TransactionStatus }): TransactionStatus {
    return this.transactions.shownStatuses([id]).get(id)?.status ?? status;
  }

  /**
   * The values of a trade that follow its transaction besides the date and the currency: the institution of its
   * account as the broker or the exchange, and a buy for money out, a sale for money in.
   * @param table - the table of the trade.
   * @param accountId - the account of the transaction.
   * @param remainder - what is left of the transaction.
   */
  private tradeValues(table: TradeTable, accountId: number, remainder: number): Record<string, unknown> {
    return { ...this.institutionOf(table, accountId), operation: remainder < 0 ? 'buy' : 'sell' };
  }

  /**
   * The broker or the exchange of a trade: the institution of the account of its transaction.
   * @param table - the table of the trade.
   * @param accountId - the account of the transaction.
   */
  private institutionOf(table: TradeTable, accountId: number): Record<string, unknown> {
    const account = this.labels.accounts.get(accountId);
    return account ? { [TRADE_INSTITUTIONS[table]]: account.institution_id } : {};
  }

  /**
   * What a new trade or a new dividend of a transaction is of: the stock whose ticker is the asset of the transaction,
   * or the crypto currency whose code it is; an asset none has, as the bank wrote it, so Save adds it.
   * @param table - the table of the record.
   * @param asset - the asset the bank named.
   * @returns the ticker as `stock` or the code as `asset`; nothing without an asset.
   */
  private assetOf(table: TradeTable | 'dividends', asset: string | null): Record<string, unknown> {
    const written = asset?.trim();
    if (!written) return {};
    if (table === 'crypto_investments')
      return { asset: this.labels.cryptoCurrencies.findByCode(written)?.code ?? written };
    return { stock: this.labels.stocks.findByTicker(written)?.ticker ?? written };
  }

  /** The values of a record that follow its account: the broker of a dividend. */
  private ownValues(table: LinkTable, accountId: number): Record<string, unknown> {
    if (table !== 'dividends') return {};
    const account = this.labels.accounts.get(accountId);
    return account ? { broker_id: account.institution_id } : {};
  }

  /**
   * What names each record on its page: the category of an expense and an income, the type of a tax and a
   * commission, the stock of a dividend and of an investment, the code of the crypto currency of a crypto investment,
   * and the account of the other side of a transfer, or its type without one.
   * @param rows - rows of `transaction_records`.
   * @returns a label per row.
   */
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

/** Whether the records of a table are split. */
function isSplit(table: LinkTable): table is SplitTable {
  return (SPLIT_TABLES as readonly string[]).includes(table);
}

/** Whether a table holds trades. */
function isTrade(table: LinkTable): table is TradeTable {
  return table === 'investments' || table === 'crypto_investments';
}

/** The side of a transfer that takes what is left of a transaction: below zero is money that left. */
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
