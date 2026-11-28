import { integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { incomeCategories } from './incomeCategories';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const incomes = convertibleTable('incomes', {
  category_id: integer('category_id')
    .notNull()
    .references(() => incomeCategories.id),
  description: text('description'),
  /** The record of this table a refund gives back; a deleted original leaves the refund, linked to nothing. */
  refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => incomes.id, { onDelete: 'set null' }),
});

export const incomesConverted = convertedTable(incomes, 'incomes_converted');
export const incomesView = convertedView(incomes, incomesConverted, 'incomes_list');
