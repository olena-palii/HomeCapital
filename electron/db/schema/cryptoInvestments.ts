import { eq, getTableColumns, sql } from 'drizzle-orm';
import { integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { cryptoCurrencies } from './cryptoCurrencies';
import { investmentOperations } from './enums';
import { convertibleTable, convertedTable } from './baseConverted';

/**
 * Buys and sales of crypto currencies at a crypto exchange; `original_amount` is the proceeds, quantity × price,
 * computed by the app.
 */
export const cryptoInvestments = convertibleTable('crypto_investments', {
  exchange_id: integer('exchange_id')
    .notNull()
    .references(() => institutions.id),
  asset_id: integer('asset_id')
    .notNull()
    .references(() => cryptoCurrencies.id),
  operation: text('operation', { enum: investmentOperations }).notNull(),
  quantity: real('quantity').notNull(),
  price: real('price').notNull(),
  description: text('description'),
});

export const cryptoInvestmentsConverted = convertedTable(cryptoInvestments, 'crypto_investments_converted');

/**
 * Crypto investments with their converted amounts and the price converted: the converted proceeds divided by the
 * quantity, null when the proceeds could not be converted.
 */
export const cryptoInvestmentsView = sqliteView('crypto_investments_list').as((qb) =>
  qb
    .select({
      ...getTableColumns(cryptoInvestments),
      currency: cryptoInvestmentsConverted.currency,
      amount: cryptoInvestmentsConverted.amount,
      rate_match: cryptoInvestmentsConverted.rate_match,
      converted_price: sql<number | null>`${cryptoInvestmentsConverted.amount} / ${cryptoInvestments.quantity}`.as(
        'converted_price',
      ),
    })
    .from(cryptoInvestments)
    .innerJoin(cryptoInvestmentsConverted, eq(cryptoInvestmentsConverted.source_id, cryptoInvestments.id)),
);
