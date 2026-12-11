import { eq, getTableColumns, sql } from 'drizzle-orm';
import { integer, sqliteView, text } from 'drizzle-orm/sqlite-core';
import type { AccountStatus, InstitutionKind } from './enums';
import { accounts } from './accounts';
import { institutions } from './institutions';
import { convertibleTable, convertedTable } from './baseConverted';

export const balances = convertibleTable('balances', {
  account_id: integer('account_id')
    .notNull()
    .references(() => accounts.id),
  description: text('description'),
});

export const balancesConverted = convertedTable(balances, 'balances_converted');

/** Balances with their converted amounts, their account, and the institution of that account. */
export const balancesView = sqliteView('balances_list').as((qb) =>
  qb
    .select({
      ...getTableColumns(balances),
      currency: balancesConverted.currency,
      amount: balancesConverted.amount,
      rate_match: balancesConverted.rate_match,
      // A balance is written by hand: it is of no transaction.
      transaction_sequence: sql<number | null>`null`.as('transaction_sequence'),
      institution_id: sql<number>`${institutions.id}`.as('institution_id'),
      institution_name: sql<string>`${institutions.name}`.as('institution_name'),
      institution_kind: sql<InstitutionKind>`${institutions.kind}`.as('institution_kind'),
      account_name: sql<string>`${accounts.name}`.as('account_name'),
      account_number: sql<string | null>`${accounts.account_number}`.as('account_number'),
      iban: sql<string | null>`${accounts.iban}`.as('iban'),
      account_currency: sql<string | null>`${accounts.currency}`.as('account_currency'),
      account_status: sql<AccountStatus>`${accounts.status}`.as('account_status'),
    })
    .from(balances)
    .innerJoin(balancesConverted, eq(balancesConverted.source_id, balances.id))
    .innerJoin(accounts, eq(accounts.id, balances.account_id))
    .innerJoin(institutions, eq(institutions.id, accounts.institution_id)),
);
