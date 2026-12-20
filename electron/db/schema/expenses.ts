import { sql } from 'drizzle-orm';
import { index, integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { categories } from './categories';
import { accounts } from './accounts';
import { transactions } from './transactions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const expenses = convertibleTable(
  'expenses',
  {
    category_id: integer('category_id')
      .notNull()
      .references(() => categories.id),
    mandatory: integer('mandatory', { mode: 'boolean' }).notNull().default(false),
    regular: integer('regular', { mode: 'boolean' }).notNull().default(false),
    subscription: integer('subscription', { mode: 'boolean' }).notNull().default(false),
    account_id: integer('account_id').references(() => accounts.id),
    description: text('description'),
    transaction_id: integer('transaction_id').references(() => transactions.id),
    refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => expenses.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('expenses_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
    index('expenses_refund_of')
      .on(t.refund_of_id)
      .where(sql`${t.refund_of_id} is not null`),
  ],
);

export const expensesConverted = convertedTable(expenses, 'expenses_converted');
export const expensesView = convertedView(expenses, expensesConverted, 'expenses_list');
