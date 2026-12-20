import { sql } from 'drizzle-orm';
import { index, integer, real, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';
import { currencies } from './currencies';
import { debtDirections, debtRecordKinds } from './enums';
import { transactions } from './transactions';

export const debts = baseTable('debts', {
  name: text('name').notNull(),
  direction: text('direction', { enum: debtDirections }).notNull(),
  currency: text('currency')
    .notNull()
    .references(() => currencies.code),
  amount: real('amount').notNull(),
  to_repay: real('to_repay').notNull(),
  start: text('start').notNull(),
  deadline: text('deadline'),
  closed_on: text('closed_on'),
});

export const debtRecords = convertibleTable(
  'debt_records',
  {
    debt_id: integer('debt_id')
      .notNull()
      .references(() => debts.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: debtRecordKinds }).notNull(),
    account_id: integer('account_id').references(() => accounts.id),
    description: text('description'),
    transaction_id: integer('transaction_id').references(() => transactions.id),
  },
  (t) => [
    index('debt_records_debt').on(t.debt_id),
    index('debt_records_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
    uniqueIndex('debt_records_opening')
      .on(t.debt_id)
      .where(sql`${t.kind} = 'opening'`),
  ],
);

export const debtRecordsConverted = convertedTable(debtRecords, 'debt_records_converted');
export const debtRecordsView = convertedView(debtRecords, debtRecordsConverted, 'debt_records_list');
