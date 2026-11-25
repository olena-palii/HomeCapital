import { integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { stocks } from './stocks';

/** Days the prices source answered a request for, per stock, as ranges that neither touch nor overlap. */
export const stockPriceSyncs = baseTable(
  'stock_price_syncs',
  {
    stock_id: integer('stock_id')
      .notNull()
      .references(() => stocks.id, { onDelete: 'cascade' }),
    synced_from: text('synced_from').notNull(),
    synced_to: text('synced_to').notNull(),
  },
  (t) => [unique('stock_price_syncs_stock_from').on(t.stock_id, t.synced_from)],
);
