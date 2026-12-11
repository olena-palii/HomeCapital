import { eq, getTableColumns, sql } from 'drizzle-orm';
import { index, integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { cryptoCurrencies } from './cryptoCurrencies';
import { transactions } from './transactions';
import { investmentOperations } from './enums';
import { convertibleTable, convertedTable } from './baseConverted';
import { transactionOrder } from './transactionOrder';

/**
 * Buys and sales of crypto currencies at a crypto exchange; `original_amount` is the money paid for a buy or received
 * for a sale, without fees.
 */
export const cryptoInvestments = convertibleTable(
  'crypto_investments',
  {
    exchange_id: integer('exchange_id')
      .notNull()
      .references(() => institutions.id),
    asset_id: integer('asset_id')
      .notNull()
      .references(() => cryptoCurrencies.id),
    operation: text('operation', { enum: investmentOperations }).notNull(),
    quantity: real('quantity').notNull(),
    description: text('description'),
    /** The transaction the trade was made of; none for a trade typed by hand. */
    transaction_id: integer('transaction_id').references(() => transactions.id),
  },
  (t) => [
    index('crypto_investments_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
  ],
);

export const cryptoInvestmentsConverted = convertedTable(cryptoInvestments, 'crypto_investments_converted');

/**
 * Crypto investments with their converted amounts, the price (the amount divided by the quantity, to eight
 * decimals), and the price converted: the converted amount divided by the quantity, null when the amount could not
 * be converted.
 */
export const cryptoInvestmentsView = sqliteView('crypto_investments_list').as((qb) =>
  qb
    .select({
      ...getTableColumns(cryptoInvestments),
      price: sql<number>`round(${cryptoInvestments.original_amount} / ${cryptoInvestments.quantity}, 8)`.as('price'),
      currency: cryptoInvestmentsConverted.currency,
      amount: cryptoInvestmentsConverted.amount,
      rate_match: cryptoInvestmentsConverted.rate_match,
      transaction_sequence: transactionOrder.sequence,
      converted_price: sql<number | null>`${cryptoInvestmentsConverted.amount} / ${cryptoInvestments.quantity}`.as(
        'converted_price',
      ),
    })
    .from(cryptoInvestments)
    .innerJoin(cryptoInvestmentsConverted, eq(cryptoInvestmentsConverted.source_id, cryptoInvestments.id))
    .leftJoin(transactionOrder, eq(transactionOrder.transaction_id, cryptoInvestments.transaction_id)),
);
