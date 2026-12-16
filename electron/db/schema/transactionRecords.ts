import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { linkTables, transferDirections } from './enums';
import { transactions } from './transactions';

/**
 * What a record of each table adds to its transaction: an expense, a tax, and a commission take money out. `key` keeps
 * the rows of the tables apart in `id`: the keys 1 to 9 leave nine different remainders of a division by 16.
 */
const linked = (table: string, sign: '+' | '-', key: number) =>
  `select id * 16 + ${key} as id, transaction_id, '${table}' as "table", id as record_id, null as direction, original_amount, ${sign}original_amount as adds, description, created_at, updated_at from ${table} where transaction_id is not null`;

/** What a trade of a table adds to its transaction: a buy takes its amount out, a sale brings it in. */
const trade = (table: string, key: number) =>
  `select id * 16 + ${key} as id, transaction_id, '${table}' as "table", id as record_id, null as direction, original_amount, case when operation = 'buy' then -original_amount else original_amount end as adds, description, created_at, updated_at from ${table} where transaction_id is not null`;

/**
 * One row per record made of a transaction, of the nine tables: what it adds to its transaction, signed. A side of a
 * transfer is a record of its transfer: the outgoing side takes money out. A debt record adds its amount in the
 * sign of its transaction. The only place that knows what each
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
  /** The time of its last write; of a side, the later one of the side and its transfer. */
  updated_at: integer('updated_at'),
}).as(
  sql.raw(
    [
      linked('expenses', '-', 1),
      linked('incomes', '+', 2),
      linked('taxes', '-', 3),
      linked('commissions', '-', 4),
      linked('dividends', '+', 5),
      `select s.id * 16 + 6 as id, s.transaction_id, 'transfers' as "table", s.transfer_id as record_id, s.direction, s.original_amount, case when s.direction = 'outgoing' then -s.original_amount else s.original_amount end as adds, s.description, s.created_at, nullif(max(coalesce(s.updated_at, 0), coalesce(x.updated_at, 0)), 0) as updated_at from transfer_sides s left join transfers x on x.id = s.transfer_id where s.transaction_id is not null`,
      trade('investments', 7),
      trade('crypto_investments', 8),
      `select d.id * 16 + 9 as id, d.transaction_id, 'debt_records' as "table", d.id as record_id, null as direction, d.original_amount, case when t.original_amount < 0 then -d.original_amount else d.original_amount end as adds, d.description, d.created_at, d.updated_at from debt_records d join transactions t on t.id = d.transaction_id`,
    ].join(' union all '),
  ),
);

/**
 * What the records of each transaction with any add up to, as `transaction_records` says: how many there are, the
 * table and the id of the first, and their sum. Written only by `ProposalOptions`, which keeps it current inside every
 * write it keeps the options of; the views of the proposals read it in place of the view, which nests too deep there.
 */
export const transactionRecordTotals = sqliteTable('transaction_record_totals', {
  transaction_id: integer('transaction_id')
    .primaryKey()
    .references(() => transactions.id, { onDelete: 'cascade' }),
  records: integer('records').notNull(),
  /** The first table of its records, A to Z. */
  table: text('table', { enum: linkTables }).notNull(),
  /** The lowest id of its records, as `min(record_id)` gives it. */
  record_id: integer('record_id').notNull(),
  /** What the records add up to, signed. */
  linked: real('linked').notNull(),
});
