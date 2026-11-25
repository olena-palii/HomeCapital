import { integer, text } from 'drizzle-orm/sqlite-core';
import { incomeCategories } from './incomeCategories';
import { institutions } from './institutions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const dividends = convertibleTable('dividends', {
  broker_id: integer('broker_id')
    .notNull()
    .references(() => institutions.id),
  stock: text('stock').notNull(),
  /** The income category of the dividend; the built-in Unknown (id 0) when none is given. */
  category_id: integer('category_id')
    .notNull()
    .default(0)
    .references(() => incomeCategories.id),
  description: text('description'),
});

export const dividendsConverted = convertedTable(dividends, 'dividends_converted');
export const dividendsView = convertedView(dividends, dividendsConverted, 'dividends_list');
