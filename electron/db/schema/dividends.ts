import { text } from 'drizzle-orm/sqlite-core';
import { brokers } from './catalogs';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const dividends = convertibleTable('dividends', {
  broker: text('broker')
    .notNull()
    .references(() => brokers.code),
  stock: text('stock').notNull(),
  description: text('description'),
});

export const dividendsConverted = convertedTable(dividends, 'dividends_converted');
export const dividendsView = convertedView(dividends, dividendsConverted, 'dividends_list');
