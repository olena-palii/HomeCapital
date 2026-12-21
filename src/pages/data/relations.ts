import { createContext, useContext } from 'react';
import type { Relation } from '@services';
import type { PageId } from '../../layout/menu';
import type { PageBack } from '../shared/PageTitle';
import { countOf } from '../../format/formatters';

type RelationTarget = {
  noun: string;
  page: PageId;
  filter: (id: number) => Record<string, unknown>;
};

const targets: Record<string, RelationTarget> = {
  balances: { noun: 'balance', page: 'data/balances', filter: (id) => ({ account_id: [String(id)] }) },
  transfers: { noun: 'transfer', page: 'data/transfers', filter: (id) => ({ account_id: [String(id)] }) },
  transactions: { noun: 'transaction', page: 'data/transactions', filter: (id) => ({ account_id: [String(id)] }) },
  accounts: { noun: 'account', page: 'data/accounts', filter: (id) => ({ institution_id: [String(id)] }) },
  commissions: {
    noun: 'commission',
    page: 'data/commissions',
    filter: (id) => ({ institution_id: [String(id)] }),
  },
  dividends: { noun: 'dividend', page: 'data/dividends', filter: (id) => ({ broker_id: [String(id)] }) },
  investments: { noun: 'investment', page: 'data/investments', filter: (id) => ({ broker_id: [String(id)] }) },
  crypto_investments: {
    noun: 'crypto investment',
    page: 'data/crypto-investments',
    filter: (id) => ({ exchange_id: [String(id)] }),
  },
  expenses: { noun: 'expense', page: 'data/expenses', filter: (id) => ({ category_id: [String(id)] }) },
  incomes: { noun: 'income', page: 'data/incomes', filter: (id) => ({ category_id: [String(id)] }) },
  taxes: { noun: 'tax', page: 'data/taxes', filter: (id) => ({ account_id: [String(id)] }) },
  statement_imports: { noun: 'statement', page: 'data/statements', filter: (id) => ({ account_id: [String(id)] }) },
  statement_formats: {
    noun: 'statement format',
    page: 'data/statement-formats',
    filter: (id) => ({ institution_id: [String(id)] }),
  },
};

const nounsOfTablesWithoutPage: Record<string, string> = {
  debt_records: 'debt record',
  rule_results: 'result',
  rule_categories: 'Vacations category',
  bank_connections: 'bank connection',
};

export function relationNoun(table: string): string | undefined {
  return targets[table]?.noun ?? nounsOfTablesWithoutPage[table];
}

type RelationWithOperation = Relation & { operation?: string };

export function relationKey(relation: RelationWithOperation): string {
  return relation.operation ? `${relation.table}-${relation.operation}` : relation.table;
}

export function relationLabel(relation: RelationWithOperation): string {
  const records = countOf(relation.count, relationNoun(relation.table) ?? relation.table);
  if (relation.operation) return `${records} ${relation.operation}`;
  return relation.currencies.length > 0 ? `${records} (${relation.currencies.join(', ')})` : records;
}

export function relationPage(table: string, id: number): PageFilters | undefined {
  const target = targets[table];
  return target && { page: target.page, filters: target.filter(id) };
}

export type PageFilters = {
  page: PageId;
  filters: Record<string, unknown>;
  details?: number;
  keepYear?: boolean;
};

export type PageLinks = {
  open: (target: PageFilters) => void;
  filters?: Record<string, unknown>;
  details?: number;
  back?: PageBack;
  onWrite?: () => void;
};

export const PageLinksContext = createContext<PageLinks>({ open: () => undefined });

export const usePageLinks = () => useContext(PageLinksContext);
