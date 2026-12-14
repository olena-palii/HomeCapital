import { sql } from 'drizzle-orm';
import { index, integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { commissionTypes } from './enums';
import { accounts } from './accounts';
import { transactions } from './transactions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';
import { feeRecordColumns, feeRecordIndexes } from './feeRecords';

export const commissions = convertibleTable(
  'commissions',
  {
    type: text('type', { enum: commissionTypes }).notNull().default('unknown'),
    investment: integer('investment', { mode: 'boolean' }).notNull().default(false),
    /** True for a commission charged on a payment or a trade: only such a commission is linked to a record. */
    withheld: integer('withheld', { mode: 'boolean' }).notNull().default(true),
    institution_id: integer('institution_id').references(() => institutions.id),
    /** The account the money left or reached; null for Unknown. An account that records point at is not deleted. */
    account_id: integer('account_id').references(() => accounts.id),
    /** True for a commission taken before the money reached any account: it has no account. */
    external: integer('external', { mode: 'boolean' }).notNull().default(false),
    description: text('description'),
    /** The transaction the record was made of; none for a record typed by hand. */
    transaction_id: integer('transaction_id').references(() => transactions.id),
    /** The record of this table a refund gives back; a deleted original leaves the refund, linked to nothing. */
    refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => commissions.id, { onDelete: 'set null' }),
    ...feeRecordColumns(),
  },
  (t) => [
    index('commissions_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
    ...feeRecordIndexes('commissions', t),
  ],
);

export const commissionsConverted = convertedTable(commissions, 'commissions_converted');
export const commissionsView = convertedView(commissions, commissionsConverted, 'commissions_list');
