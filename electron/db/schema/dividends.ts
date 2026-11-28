import { integer, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { stocks } from './stocks';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const dividends = convertibleTable('dividends', {
  broker_id: integer('broker_id')
    .notNull()
    .references(() => institutions.id),
  stock_id: integer('stock_id')
    .notNull()
    .references(() => stocks.id),
  description: text('description'),
});

export const dividendsConverted = convertedTable(dividends, 'dividends_converted');
export const dividendsView = convertedView(dividends, dividendsConverted, 'dividends_list');
