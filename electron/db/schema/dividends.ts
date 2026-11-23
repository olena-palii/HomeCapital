import { integer, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const dividends = convertibleTable('dividends', {
  broker_id: integer('broker_id')
    .notNull()
    .references(() => institutions.id),
  stock: text('stock').notNull(),
  description: text('description'),
});

export const dividendsConverted = convertedTable(dividends, 'dividends_converted');
export const dividendsView = convertedView(dividends, dividendsConverted, 'dividends_list');
