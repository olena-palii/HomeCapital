import { createContext, useContext } from 'react';
import type { Relation } from '@services';
import type { PageId } from '../../layout/menu';
import type { PageBack } from '../shared/PageTitle';
import { countOf } from '../../format/formatters';

/** Where a relation leads: the page of the records and its filter for the row they point at. */
type RelationTarget = {
  /** The records in the singular: "balance". */
  noun: string;
  page: PageId;
  /** The filter of the page that keeps the records of the row with this id. */
  filter: (id: number) => Record<string, unknown>;
};

/** The tables whose records point at an account, an institution, or a category. */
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
  // Only an account has taxes among its related records.
  taxes: { noun: 'tax', page: 'data/taxes', filter: (id) => ({ account_id: [String(id)] }) },
  statement_imports: { noun: 'statement', page: 'data/statements', filter: (id) => ({ account_id: [String(id)] }) },
  statement_formats: {
    noun: 'statement format',
    page: 'data/statement-formats',
    filter: (id) => ({ institution_id: [String(id)] }),
  },
};

/**
 * The records of the tables that have no page to link to, in the singular: what a related-records line says of them.
 * `tests/unit/renderer/data/relations.test.ts` fails on a table a relation can name that has a noun in neither list.
 */
const nouns: Record<string, string> = {
  debt_records: 'debt record',
  rule_results: 'result',
  rule_categories: 'Vacations category',
};

/**
 * The records of a table as a related-records line names them, in the singular.
 * @param table - the table of the related records.
 * @returns the noun, or nothing for a table no relation names.
 */
export function relationNoun(table: string): string | undefined {
  return targets[table]?.noun ?? nouns[table];
}

/** What a related-records link may say besides its table: the operation of the transactions of a statement import. */
type RelationWithOperation = Relation & { operation?: string };

/**
 * What tells the links of a record apart: the table, and the operation of a table listed once per operation.
 * @param relation - the relation.
 */
export function relationKey(relation: RelationWithOperation): string {
  return relation.operation ? `${relation.table}-${relation.operation}` : relation.table;
}

/**
 * A relation as its link names it.
 * @returns the count with its noun, then the operation or the original currencies: "13 balances (UAH, USD)",
 *   "2 accounts", "3 transactions created".
 */
export function relationLabel(relation: RelationWithOperation): string {
  const records = countOf(relation.count, relationNoun(relation.table) ?? relation.table);
  if (relation.operation) return `${records} ${relation.operation}`;
  return relation.currencies.length > 0 ? `${records} (${relation.currencies.join(', ')})` : records;
}

/**
 * Where the link of a relation leads.
 * @param table - the table of the related records.
 * @param id - the row they point at.
 * @returns the page and its filters, or nothing for a table without a page.
 */
export function relationPage(table: string, id: number): PageFilters | undefined {
  const target = targets[table];
  return target && { page: target.page, filters: target.filter(id) };
}

/** A page opened with filters applied, and with the details of a record open. */
export type PageFilters = {
  page: PageId;
  filters: Record<string, unknown>;
  details?: number;
  /** Keeps the year of the header on a page that follows it, for a link that is about that year. */
  keepYear?: boolean;
};

/** How a page opens another one with filters, and the filters it was opened with itself. */
export type PageLinks = {
  /** Opens a page with filters applied; a page that follows the year shows every year, or the year as it is with `keepYear`. */
  open: (target: PageFilters) => void;
  /** The filters this page was opened with; none when it was opened from the menu. */
  filters?: Record<string, unknown>;
  /** The record whose details this page was opened with; none when it was opened from the menu. */
  details?: number;
  /** The way back to the page whose link opened this one, kept as it was; none after a write or from the menu. */
  back?: PageBack;
  /** Called after every write on this page: the page it was opened from no longer shows what is stored. */
  onWrite?: () => void;
};

/** Given by the app shell; a page rendered alone opens nothing and has no filters. */
export const PageLinksContext = createContext<PageLinks>({ open: () => undefined });

export const usePageLinks = () => useContext(PageLinksContext);
