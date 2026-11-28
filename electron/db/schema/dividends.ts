import { integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { stocks } from './stocks';
import { accounts } from './accounts';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const dividends = convertibleTable('dividends', {
  broker_id: integer('broker_id')
    .notNull()
    .references(() => institutions.id),
  stock_id: integer('stock_id')
    .notNull()
    .references(() => stocks.id),
  /** The account the money left or reached; null for Unknown. An account that records point at is not deleted. */
  account_id: integer('account_id').references(() => accounts.id),
  description: text('description'),
  /** The record of this table a refund gives back; a deleted original leaves the refund, linked to nothing. */
  refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => dividends.id, { onDelete: 'set null' }),
});

export const dividendsConverted = convertedTable(dividends, 'dividends_converted');
export const dividendsView = convertedView(dividends, dividendsConverted, 'dividends_list');
