import { eq, getTableColumns, sql } from 'drizzle-orm';
import { integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { stocks } from './stocks';
import { investmentOperations } from './enums';
import { convertibleTable, convertedTable } from './baseConverted';

/** Buys and sales of stocks; `original_amount` is the proceeds, quantity × price, computed by the app. */
export const investments = convertibleTable('investments', {
  broker_id: integer('broker_id')
    .notNull()
    .references(() => institutions.id),
  stock_id: integer('stock_id')
    .notNull()
    .references(() => stocks.id),
  operation: text('operation', { enum: investmentOperations }).notNull(),
  quantity: real('quantity').notNull(),
  price: real('price').notNull(),
  description: text('description'),
});

export const investmentsConverted = convertedTable(investments, 'investments_converted');

/**
 * Investments with their converted amounts, the current asset class of their stock, and the price converted: the
 * converted proceeds divided by the quantity, null when the proceeds could not be converted.
 */
export const investmentsView = sqliteView('investments_list').as((qb) =>
  qb
    .select({
      ...getTableColumns(investments),
      asset_class: stocks.asset_class,
      currency: investmentsConverted.currency,
      amount: investmentsConverted.amount,
      rate_match: investmentsConverted.rate_match,
      converted_price: sql<number | null>`${investmentsConverted.amount} / ${investments.quantity}`.as(
        'converted_price',
      ),
    })
    .from(investments)
    .innerJoin(investmentsConverted, eq(investmentsConverted.source_id, investments.id))
    .innerJoin(stocks, eq(stocks.id, investments.stock_id)),
);
