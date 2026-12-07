import { sql } from 'drizzle-orm';
import { integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { linkTables, transferDirections } from './enums';

/**
 * What a record of each table adds to its transaction: an expense, a tax, and a commission take money out. `key` keeps
 * the rows of the tables apart in `id`: the keys 1 to 8 leave eight different remainders of a division by 8.
 */
const linked = (table: string, sign: '+' | '-', key: number) =>
  `select id * 8 + ${key} as id, transaction_id, '${table}' as "table", id as record_id, null as direction, original_amount, ${sign}original_amount as adds, description, created_at from ${table} where transaction_id is not null`;

/** What a trade of a table adds to its transaction: a buy takes its amount out, a sale brings it in. */
const trade = (table: string, key: number) =>
  `select id * 8 + ${key} as id, transaction_id, '${table}' as "table", id as record_id, null as direction, original_amount, case when operation = 'buy' then -original_amount else original_amount end as adds, description, created_at from ${table} where transaction_id is not null`;

/**
 * One row per record made of a transaction, of the eight tables: what it adds to its transaction, signed. A side of a
 * transfer is a record of its transfer: the outgoing side takes money out. The only place that knows what each
 * table adds.
 */
export const transactionRecordsView = sqliteView('transaction_records', {
  /** A key of the row, unique in the view: the id of the record, or of the side, with its table. */
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  table: text('table', { enum: linkTables }).notNull(),
  /** The id of the record; of the transfer for a side. */
  record_id: integer('record_id').notNull(),
  direction: text('direction', { enum: transferDirections }),
  original_amount: real('original_amount').notNull(),
  adds: real('adds').notNull(),
  description: text('description'),
  created_at: integer('created_at').notNull(),
}).as(
  sql.raw(
    [
      linked('expenses', '-', 1),
      linked('incomes', '+', 2),
      linked('taxes', '-', 3),
      linked('commissions', '-', 4),
      linked('dividends', '+', 5),
      `select id * 8 + 6 as id, transaction_id, 'transfers' as "table", transfer_id as record_id, direction, original_amount, case when direction = 'outgoing' then -original_amount else original_amount end as adds, description, created_at from transfer_sides where transaction_id is not null`,
      trade('investments', 7),
      trade('crypto_investments', 8),
    ].join(' union all '),
  ),
);
