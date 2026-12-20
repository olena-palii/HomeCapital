import { sql } from 'drizzle-orm';
import { index, integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { incomeCategories } from './incomeCategories';
import { accounts } from './accounts';
import { transactions } from './transactions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const incomes = convertibleTable(
  'incomes',
  {
    category_id: integer('category_id')
      .notNull()
      .references(() => incomeCategories.id),
    account_id: integer('account_id').references(() => accounts.id),
    description: text('description'),
    passive: integer('passive', { mode: 'boolean' }).notNull().default(false),
    transaction_id: integer('transaction_id').references(() => transactions.id),
    refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => incomes.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('incomes_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
  ],
);

export const incomesConverted = convertedTable(incomes, 'incomes_converted');
export const incomesView = convertedView(incomes, incomesConverted, 'incomes_list');
