import { integer, real, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { stocks } from './stocks';

/** The close of a stock on a day, in the trading currency of the stock. */
export const stockPrices = baseTable(
  'stock_prices',
  {
    stock_id: integer('stock_id')
      .notNull()
      .references(() => stocks.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    close: real('close').notNull(),
  },
  (t) => [unique('stock_prices_stock_date').on(t.stock_id, t.date)],
);
