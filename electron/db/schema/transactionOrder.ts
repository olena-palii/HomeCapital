import { integer, sqliteTable, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const transactionOrder = sqliteTable(
  'transaction_order',
  {
    transaction_id: integer('transaction_id').primaryKey(),
    sequence: integer('sequence').notNull(),
  },
  (t) => [uniqueIndex('transaction_order_sequence').on(t.sequence)],
);
