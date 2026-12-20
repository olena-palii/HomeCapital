import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { linkTables, transferDirections } from './enums';
import { transactions } from './transactions';

const signedRecordRows = (table: string, sign: '+' | '-', tableKey: number) =>
  `select id * 16 + ${tableKey} as id, transaction_id, '${table}' as "table", id as record_id, null as direction, original_amount, ${sign}original_amount as adds, description, created_at, updated_at from ${table} where transaction_id is not null`;

const tradeRows = (table: string, tableKey: number) =>
  `select id * 16 + ${tableKey} as id, transaction_id, '${table}' as "table", id as record_id, null as direction, original_amount, case when operation = 'buy' then -original_amount else original_amount end as adds, description, created_at, updated_at from ${table} where transaction_id is not null`;

export const transactionRecordsView = sqliteView('transaction_records', {
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  table: text('table', { enum: linkTables }).notNull(),
  record_id: integer('record_id').notNull(),
  direction: text('direction', { enum: transferDirections }),
  original_amount: real('original_amount').notNull(),
  adds: real('adds').notNull(),
  description: text('description'),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
}).as(
  sql.raw(
    [
      signedRecordRows('expenses', '-', 1),
      signedRecordRows('incomes', '+', 2),
      signedRecordRows('taxes', '-', 3),
      signedRecordRows('commissions', '-', 4),
      signedRecordRows('dividends', '+', 5),
      `select s.id * 16 + 6 as id, s.transaction_id, 'transfers' as "table", s.transfer_id as record_id, s.direction, s.original_amount, case when s.direction = 'outgoing' then -s.original_amount else s.original_amount end as adds, s.description, s.created_at, nullif(max(coalesce(s.updated_at, 0), coalesce(x.updated_at, 0)), 0) as updated_at from transfer_sides s left join transfers x on x.id = s.transfer_id where s.transaction_id is not null`,
      tradeRows('investments', 7),
      tradeRows('crypto_investments', 8),
      `select d.id * 16 + 9 as id, d.transaction_id, 'debt_records' as "table", d.id as record_id, null as direction, d.original_amount, case when t.original_amount < 0 then -d.original_amount else d.original_amount end as adds, d.description, d.created_at, d.updated_at from debt_records d join transactions t on t.id = d.transaction_id`,
    ].join(' union all '),
  ),
);

export const transactionRecordTotals = sqliteTable('transaction_record_totals', {
  transaction_id: integer('transaction_id')
    .primaryKey()
    .references(() => transactions.id, { onDelete: 'cascade' }),
  records: integer('records').notNull(),
  table: text('table', { enum: linkTables }).notNull(),
  record_id: integer('record_id').notNull(),
  linked: real('linked').notNull(),
});
