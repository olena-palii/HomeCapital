import { sql } from 'drizzle-orm';
import { integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { origins } from './enums';

/** The crypto currencies the user keeps: what crypto investments buy and sell. They have no rate. */
export const cryptoCurrencies = baseTable('crypto_currencies', {
  /** 2 to 10 letters and digits in upper case; never the code of a currency of the catalog. */
  code: text('code').notNull().unique(),
  name: text('name'),
});

/**
 * The crypto currencies, each with what was bought of it less what was sold, by the crypto investments of every
 * year; `0` without crypto investments.
 */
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
