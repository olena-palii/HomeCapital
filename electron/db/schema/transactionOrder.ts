import { integer, sqliteTable, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * The place of every transaction among all transactions, oldest first, from 1 to the count of transactions: by the
 * date of the bank, the moment in UTC (a transaction without one first), the start of the period of the statement that
 * created it, the id of that statement, its place in the file, and its id. Written only by `TransactionOrder`
 * (`db/transaction-order.ts`), which works it out again in the database transaction of every write that can move a
 * transaction; `transactions_list` and the list views of records join it on `transaction_id`.
 */
export const transactionOrder = sqliteTable(
  'transaction_order',
  {
    transaction_id: integer('transaction_id').primaryKey(),
    sequence: integer('sequence').notNull(),
  },
  (t) => [uniqueIndex('transaction_order_sequence').on(t.sequence)],
);
