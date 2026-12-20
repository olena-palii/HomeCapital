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

const tradeTablesOfInstitutionKind: Partial<Record<LinkTable, string>> = {
  investments: 'broker',
  crypto_investments: 'exchange',
};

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

export type DebtRecordKind = 'opening' | 'repayment';

export const debtItems: Record<DebtRecordKind, { value: string; label: string }> = {
  opening: { value: 'debt_records:opening', label: 'Debt' },
  repayment: { value: 'debt_records:repayment', label: 'Debt Repayment' },
};

export function itemTable(value: string): { table: LinkTable; kind?: DebtRecordKind } {
  const [table, kind] = value.split(':');
  return kind ? { table: table as LinkTable, kind: kind as DebtRecordKind } : { table: table as LinkTable };
}

export const resultLinkTable = (table: NonNullable<ProposalMatch['table']>): LinkTable =>
  table === 'debts' ? 'debt_records' : table;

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

export function newRecordItems(institutionKind: string | undefined): ActionMenuItem[] {
  return recordItems.filter((item) => {
    const kind = tradeTablesOfInstitutionKind[item.value as LinkTable];
    return kind === undefined || kind === institutionKind;
  });
}

export function recordTarget(table: LinkTable, id: number, transactionId: number): PageFilters {
  const pageListsDebtsNotRecords = table === 'debt_records';
  if (pageListsDebtsNotRecords) return { page: recordPages[table], filters: {} };
  return { page: recordPages[table], filters: { transaction_id: [String(transactionId)] }, details: id };
}

export function reconciliationTarget(transactionId: number, status: TransactionStatus): PageFilters {
  return { page: 'data/reconciliation', filters: { tab: status }, details: transactionId };
}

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

export function alsoDeletes(relations: { table: string; count: number }[]): string | null {
  const counts = recordCounts(relations);
  return counts && `Also deletes ${counts}.`;
}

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
