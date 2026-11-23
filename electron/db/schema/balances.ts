import { eq, getTableColumns, sql } from 'drizzle-orm';
import { integer, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { accountTypes } from './enums';
import type { InstitutionKind } from './enums';
import { institutions } from './institutions';
import { convertibleTable, convertedTable } from './baseConverted';

export const balances = convertibleTable('balances', {
  /** The built-in Cash (id 0) unless the money is held in a bank or a broker. */
  institution_id: integer('institution_id')
    .notNull()
    .default(0)
    .references(() => institutions.id),
  /** Null when not set. */
  account_type: text('account_type', { enum: accountTypes }),
  /** The last four digits of the account or card number; null when not set. */
  last_four: text('last_four'),
  description: text('description'),
});

export const balancesConverted = convertedTable(balances, 'balances_converted');

/** Balances with their converted amounts, and the name and kind of their institution. */
export const balancesView = sqliteView('balances_list').as((qb) =>
  qb
    .select({
      ...getTableColumns(balances),
      currency: balancesConverted.currency,
      amount: balancesConverted.amount,
      rate_match: balancesConverted.rate_match,
      institution_name: sql<string>`${institutions.name}`.as('institution_name'),
      institution_kind: sql<InstitutionKind>`${institutions.kind}`.as('institution_kind'),
    })
    .from(balances)
    .innerJoin(balancesConverted, eq(balancesConverted.source_id, balances.id))
    .innerJoin(institutions, eq(institutions.id, balances.institution_id)),
);
