import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  CircleDollarSign,
  FileText,
  HandCoins,
  Handshake,
  Receipt,
  Scale,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { LinkTable, ProposalMatch, TransactionStatus } from '@services';
import type { ActionMenuItem } from '../../components/base';
import type { PageId } from '../../layout/menu';
import type { PageFilters } from '../data/relations';
import { countOf } from '../../format/formatters';

/** The tables whose records are made of a transaction, in the order New record offers them. */
export const linkTables: readonly LinkTable[] = [
  'expenses',
  'incomes',
  'taxes',
  'commissions',
  'dividends',
  'transfers',
  'investments',
  'crypto_investments',
  'debt_records',
];

/** The tables offered only for a transaction on an account of an institution of a kind: trades of its kind. */
const tradeKinds: Partial<Record<LinkTable, string>> = { investments: 'broker', crypto_investments: 'exchange' };

/** A record of each table, as a title names it: "Add Expense". */
export const recordNames: Record<LinkTable, string> = {
  expenses: 'Expense',
  incomes: 'Income',
  taxes: 'Tax',
  commissions: 'Commission',
  dividends: 'Dividend',
  transfers: 'Transfer',
  investments: 'Investment',
  crypto_investments: 'Crypto Investment',
  debt_records: 'Debt',
};

/** What New record offers of a debt: the opening of a new debt, or a repayment of an open one. */
export type DebtRecordKind = 'opening' | 'repayment';

/** The item of New record of each kind of a debt record: its value names the table and the kind. */
export const debtItems: Record<DebtRecordKind, { value: string; label: string }> = {
  opening: { value: 'debt_records:opening', label: 'Debt' },
  repayment: { value: 'debt_records:repayment', label: 'Debt Repayment' },
};

/**
 * The table and the kind of a debt record an item of New record names.
 * @param value - the value of the item: a table, or `debt_records:` and a kind.
 */
export function itemTable(value: string): { table: LinkTable; kind?: DebtRecordKind } {
  const [table, kind] = value.split(':');
  return kind ? { table: table as LinkTable, kind: kind as DebtRecordKind } : { table: table as LinkTable };
}

/**
 * The table whose record a result of a rule makes: a result Debt makes the opening of a debt.
 * @param table - the table of the result.
 */
export const resultLinkTable = (table: NonNullable<ProposalMatch['table']>): LinkTable =>
  table === 'debts' ? 'debt_records' : table;

/** The page of the records of each table. */
const recordPages: Record<LinkTable, PageId> = {
  expenses: 'data/expenses',
  incomes: 'data/incomes',
  taxes: 'data/taxes',
  commissions: 'data/commissions',
  dividends: 'data/dividends',
  transfers: 'data/transfers',
  investments: 'data/investments',
  crypto_investments: 'data/crypto-investments',
  debt_records: 'data/debts',
};

/** The items of New record: a record of each table, and of a debt its opening and a repayment. */
const recordItems: ActionMenuItem[] = linkTables.flatMap((table): ActionMenuItem[] =>
  table === 'debt_records'
    ? [
        { ...debtItems.opening, icon: Handshake },
        { ...debtItems.repayment, icon: HandCoins },
      ]
    : [
        {
          value: table,
          label: recordNames[table],
          icon: {
            expenses: Receipt,
            incomes: Wallet,
            taxes: FileText,
            commissions: Scale,
            dividends: CircleDollarSign,
            transfers: ArrowLeftRight,
            investments: TrendingUp,
            crypto_investments: ChartNoAxesCombined,
          }[table],
        },
      ],
);

/**
 * The items of New record of a transaction: a record of each of the six tables, and a trade on an account of a
 * broker or an exchange.
 * @param institutionKind - the kind of the institution of the account of the transaction.
 */
export function newRecordItems(institutionKind: string | undefined): ActionMenuItem[] {
  return recordItems.filter((item) => {
    const kind = tradeKinds[item.value as LinkTable];
    return kind === undefined || kind === institutionKind;
  });
}

/**
 * Where a record made of a transaction opens: its page, showing the records of the transaction, with its details.
 * @param table - the table of the record.
 * @param id - the record; the transfer for a side.
 * @param transactionId - its transaction.
 */
export function recordTarget(table: LinkTable, id: number, transactionId: number): PageFilters {
  // A debt record opens its page of debts: the page lists debts, not their records.
  if (table === 'debt_records') return { page: recordPages[table], filters: {} };
  return { page: recordPages[table], filters: { transaction_id: [String(transactionId)] }, details: id };
}

/**
 * Where a transaction opens on Reconciliation: the tab of its status, with its details.
 * @param transactionId - the transaction.
 * @param status - its status.
 */
export function reconciliationTarget(transactionId: number, status: TransactionStatus): PageFilters {
  return { page: 'data/reconciliation', filters: { tab: status }, details: transactionId };
}

/** The records of each table in the singular, as a warning counts them; a side of a transfer is `transfer_sides`. */
const recordNouns: Record<string, string> = {
  expenses: 'expense',
  incomes: 'income',
  taxes: 'tax',
  commissions: 'commission',
  dividends: 'dividend',
  transfer_sides: 'side of a transfer',
  investments: 'investment',
  crypto_investments: 'crypto investment',
  debt_records: 'debt record',
};

/**
 * Records per table as a text counts them: `12 expenses, 2 commissions, and 1 side of a transfer`.
 * @param relations - the records of transactions per table; other tables are left out.
 * @returns the text; `null` when there are no records.
 */
export function recordCounts(relations: { table: string; count: number }[]): string | null {
  const parts = relations
    .filter((relation) => relation.table in recordNouns && relation.count > 0)
    .map(({ table, count }) =>
      table === 'transfer_sides'
        ? `${count} ${count === 1 ? 'side' : 'sides'} of a transfer`
        : countOf(count, recordNouns[table]),
    );
  if (parts.length === 0) return null;
  return parts.length === 1
    ? parts[0]
    : parts.length === 2
      ? `${parts[0]} and ${parts[1]}`
      : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

/**
 * What deleting transactions also deletes, as the warning of a delete says it: `Also deletes 12 expenses, 2
 * commissions, and 1 side of a transfer.`
 * @param relations - the records of the transactions per table; other tables are left out.
 * @returns the sentence; `null` when they have no records.
 */
export function alsoDeletes(relations: { table: string; count: number }[]): string | null {
  const counts = recordCounts(relations);
  return counts && `Also deletes ${counts}.`;
}

/** What the toast of Approve for a selection says: `12 approved, 3 ignored. 5 left for review. 2 failed.` */
export function approvedText(counts: { approved: number; ignored: number; left: number; failed: number }): string {
  const done = [
    ...(counts.approved > 0 ? [`${counts.approved} approved`] : []),
    ...(counts.ignored > 0 ? [`${counts.ignored} ignored`] : []),
  ];
  const parts = [
    ...(done.length > 0 ? [`${done.join(', ')}.`] : []),
    ...(counts.left > 0 ? [`${counts.left} left for review.`] : []),
    ...(counts.failed > 0 ? [`${counts.failed} failed.`] : []),
  ];
  return parts.length > 0 ? parts.join(' ') : 'Nothing approved.';
}
