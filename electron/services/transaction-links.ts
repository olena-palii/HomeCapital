import { linkTables } from '@db';
import type {
  LinkTable,
  ReadRepository,
  Relation,
  TransactionStatus,
  TransferDirection,
  transactionRecordsView,
} from '@db';
import { capitalize, errorNotFound } from './core';
import type { Issue, Result } from './core';
import type { AccountService } from './accounts';
import type { CategoryService } from './categories';
import type { CommissionService } from './commissions';
import type { DividendService } from './dividends';
import type { ExpenseService } from './expenses';
import type { IncomeCategoryService } from './income-categories';
import type { IncomeService } from './incomes';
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
};

/** What names the records of the six tables. */
export type LinkLabels = {
  categories: CategoryService;
  incomeCategories: IncomeCategoryService;
  stocks: StockService;
  accounts: AccountService;
};

export const errorTransactionIgnored = 'Transaction is ignored';
export const errorTransactionApproved = 'Transaction is approved';
export const errorExternalRecord = 'External record has no transaction';

/** What a record of each table adds to its transaction, by the sign of its amount; a side of a transfer by its direction. */
const SIGNS: Record<Exclude<LinkTable, 'transfers'>, 1 | -1> = {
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

/** An amount rounded to two decimals; never -0. */
const round2 = (amount: number) => Math.round(amount * 100) / 100 || 0;

/** The tables with an External record: taken before the money reached any account. */
const EXTERNAL_TABLES: readonly LinkTable[] = ['taxes', 'commissions'];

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
  ) {
    transactions.onDeleting((ids) => this.deleteRecordsOf(ids));
    transactions.onChanged((changes) => this.follow(changes));
    transactions.setRecordsSource({ counts: (ids) => this.countsOf(ids), added: (ids) => this.recordsOf(ids) });
  }

  /** The records made of transactions, oldest first. */
  private recordsOf(ids: number[]): TransactionRecordRow[] {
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
    const counts = new Map<string, number>();
    for (const row of this.recordsOf(ids)) {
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
    for (const row of this.recordsOf(ids)) {
      const result =
        row.table === 'transfers'
          ? this.services.transfers.removeSide(row.record_id, row.direction as TransferDirection)
          : this.services[row.table].delete(row.record_id);
      if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    }
  }

  /**
   * Makes the records of changed transactions follow them: every record takes the new date, currency, and account;
   * the only record of a transaction that added up to its amount takes the new amount, in the sign of its table.
   * Other records keep their amounts.
   * @param changes - each transaction before and after.
   * @throws Error when a record cannot take the values: the change of the transactions is undone.
   */
  private follow(changes: TransactionChange[]): void {
    for (const { before, after } of changes) {
      const kept = (key: 'date' | 'original_amount' | 'original_currency' | 'account_id') => before[key] === after[key];
      if (kept('date') && kept('original_amount') && kept('original_currency') && kept('account_id')) continue;
      const rows = this.recordsOf([after.id]);
      const whole = rows.length === 1 && round2(rows[0].adds) === round2(before.original_amount);
      for (const row of rows) {
        const result =
          row.table === 'transfers'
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
    return {
      ok: true,
      data: { ...own, ...this.ownValues(table, own.account_id), original_amount: round2(SIGNS[table] * remainder) },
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
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return notFound(transactionId);
    if (transaction.status === 'ignored') return failed(errorTransactionIgnored);
    if (transaction.status === 'approved') return failed(errorTransactionApproved);
    if (EXTERNAL_TABLES.includes(table) && input.external === true) return failed(errorExternalRecord);
    const own = {
      date: transaction.date,
      original_currency: transaction.original_currency,
      account_id: transaction.account_id,
    };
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
        status: transaction.status,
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
      status: transaction.status,
      bank_description: transaction.bank_description,
      bank_counterparty: transaction.bank_counterparty,
      bank_original_amount: transaction.bank_original_amount,
      bank_original_currency: transaction.bank_original_currency,
    };
  }

  /** The values of a record that follow its account: the broker of a dividend. */
  private ownValues(table: LinkTable, accountId: number): Record<string, unknown> {
    if (table !== 'dividends') return {};
    const account = this.labels.accounts.get(accountId);
    return account ? { broker_id: account.institution_id } : {};
  }

  /**
   * What names each record on its page: the category of an expense and an income, the type of a tax and a
   * commission, the stock of a dividend, and the account of the other side of a transfer, or its type without one.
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

/** The side of a transfer that takes what is left of a transaction: below zero is money that left. */
function sideOf(remainder: number): TransferDirection {
  return remainder < 0 ? 'outgoing' : 'incoming';
}

function notFound<T>(id: number): Result<T> {
  return { ok: false, issues: [{ message: errorNotFound(id) }] };
}

function failed<T>(message: string): Result<T> {
  const issue: Issue = { message };
  return { ok: false, issues: [issue] };
}
