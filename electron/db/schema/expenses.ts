import { integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { categories } from './categories';
import { accounts } from './accounts';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const expenses = convertibleTable('expenses', {
  category_id: integer('category_id')
    .notNull()
    .references(() => categories.id),
  mandatory: integer('mandatory', { mode: 'boolean' }).notNull().default(false),
  regular: integer('regular', { mode: 'boolean' }).notNull().default(false),
  subscription: integer('subscription', { mode: 'boolean' }).notNull().default(false),
  /** The account the money left or reached; null for Unknown. An account that records point at is not deleted. */
  account_id: integer('account_id').references(() => accounts.id),
  description: text('description'),
  /** The record of this table a refund gives back; a deleted original leaves the refund, linked to nothing. */
  refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => expenses.id, { onDelete: 'set null' }),
});

export const expensesConverted = convertedTable(expenses, 'expenses_converted');
export const expensesView = convertedView(expenses, expensesConverted, 'expenses_list');
