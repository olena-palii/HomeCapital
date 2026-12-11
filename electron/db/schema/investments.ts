import { eq, getTableColumns, sql } from 'drizzle-orm';
import { index, integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { stocks } from './stocks';
import { transactions } from './transactions';
import { investmentOperations } from './enums';
import { convertibleTable, convertedTable } from './baseConverted';
import { transactionOrder } from './transactionOrder';

/** Buys and sales of stocks; `original_amount` is the money paid for a buy or received for a sale, without fees. */
export const investments = convertibleTable(
  'investments',
  {
    broker_id: integer('broker_id')
      .notNull()
      .references(() => institutions.id),
    stock_id: integer('stock_id')
      .notNull()
      .references(() => stocks.id),
    operation: text('operation', { enum: investmentOperations }).notNull(),
    quantity: real('quantity').notNull(),
    description: text('description'),
    /** The transaction the trade was made of; none for a trade typed by hand. */
    transaction_id: integer('transaction_id').references(() => transactions.id),
  },
  (t) => [
    index('investments_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
  ],
);

export const investmentsConverted = convertedTable(investments, 'investments_converted');

/**
 * Investments with their converted amounts, the current asset class of their stock, the price (the amount divided by
 * the quantity, to six decimals), and the price converted: the converted amount divided by the quantity, null when
 * the amount could not be converted.
 */
export const investmentsView = sqliteView('investments_list').as((qb) =>
  qb
    .select({
      ...getTableColumns(investments),
      price: sql<number>`round(${investments.original_amount} / ${investments.quantity}, 6)`.as('price'),
      asset_class: stocks.asset_class,
      currency: investmentsConverted.currency,
      amount: investmentsConverted.amount,
      rate_match: investmentsConverted.rate_match,
      transaction_sequence: transactionOrder.sequence,
      converted_price: sql<number | null>`${investmentsConverted.amount} / ${investments.quantity}`.as(
        'converted_price',
      ),
    })
    .from(investments)
    .innerJoin(investmentsConverted, eq(investmentsConverted.source_id, investments.id))
    .leftJoin(transactionOrder, eq(transactionOrder.transaction_id, investments.transaction_id))
    .innerJoin(stocks, eq(stocks.id, investments.stock_id)),
);
