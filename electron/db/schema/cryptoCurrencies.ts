import { sql } from 'drizzle-orm';
import { integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { origins } from './enums';

export const cryptoCurrencies = baseTable('crypto_currencies', {
  code: text('code').notNull().unique(),
  name: text('name'),
});

export const cryptoCurrenciesView = sqliteView('crypto_currencies_list', {
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  code: text('code').notNull(),
  name: text('name'),
  quantity: real('quantity').notNull(),
}).as(
  sql`select c.id, c.created_at, c.updated_at, c.origin, c.code, c.name, coalesce((select round(sum(case when i.operation = 'buy' then i.quantity else -i.quantity end), 8) from crypto_investments i where i.asset_id = c.id), 0) as quantity from crypto_currencies c`,
);
