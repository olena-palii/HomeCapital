import { sql } from 'drizzle-orm';
import { integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { origins } from './enums';

/** The crypto currencies the user keeps: what a crypto account holds. Their amounts are never converted. */
export const cryptoCurrencies = baseTable('crypto_currencies', {
  /** 2 to 10 letters and digits in upper case; never the code of a currency of the catalog. */
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
});

/**
 * The crypto currencies, each with what the crypto accounts hold of it: all that was received on them less all
 * that was sent from them, in every year; `0` without such transfers.
 */
export const cryptoCurrenciesView = sqliteView('crypto_currencies_list', {
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  quantity: real('quantity').notNull(),
}).as(
  sql`select c.id, c.created_at, c.updated_at, c.origin, c.code, c.name, coalesce((select round(sum(case when s.direction = 'incoming' then s.original_amount else -s.original_amount end), 8) from transfer_sides s join accounts a on a.id = s.account_id where a.type = 'crypto' and s.original_currency = c.code), 0) as quantity from crypto_currencies c`,
);
