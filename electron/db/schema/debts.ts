import { sql } from 'drizzle-orm';
import { index, integer, real, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';
import { currencies } from './currencies';
import { debtDirections, debtRecordKinds } from './enums';
import { transactions } from './transactions';

/**
 * Money lent to someone or borrowed from someone. What came back is worked out from its debt records on every read.
 */
export const debts = baseTable('debts', {
  name: text('name').notNull(),
  direction: text('direction', { enum: debtDirections }).notNull(),
  /** Amount, To repay, and Repaid are in it; the currency of the opening when the debt has one. */
  currency: text('currency')
    .notNull()
    .references(() => currencies.code),
  /** What was lent or borrowed, above zero. */
  amount: real('amount').notNull(),
  /** What is expected back, above zero; fixed at what was repaid by a Close. */
  to_repay: real('to_repay').notNull(),
  /** `YYYY-MM-DD`. */
  start: text('start').notNull(),
  /** `YYYY-MM-DD`; null when there is none. */
  deadline: text('deadline'),
  /** `YYYY-MM-DD` of a Close by hand; null otherwise. */
  closed_on: text('closed_on'),
});

/**
 * A record of a debt made of a transaction: the money that opened the debt, or money that repaid it. Its amount is
 * above zero; what it adds to its transaction has the sign of the transaction.
 */
export const debtRecords = convertibleTable(
  'debt_records',
  {
    debt_id: integer('debt_id')
      .notNull()
      .references(() => debts.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: debtRecordKinds }).notNull(),
    /** The account of its transaction. */
    account_id: integer('account_id').references(() => accounts.id),
    description: text('description'),
    /** The transaction the record was made of. */
    transaction_id: integer('transaction_id').references(() => transactions.id),
  },
  (t) => [
    index('debt_records_debt').on(t.debt_id),
    index('debt_records_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
    // A debt has one opening at most.
    uniqueIndex('debt_records_opening')
      .on(t.debt_id)
      .where(sql`${t.kind} = 'opening'`),
  ],
);

export const debtRecordsConverted = convertedTable(debtRecords, 'debt_records_converted');
export const debtRecordsView = convertedView(debtRecords, debtRecordsConverted, 'debt_records_list');
