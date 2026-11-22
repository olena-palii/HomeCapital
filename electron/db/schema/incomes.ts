import { integer, text } from 'drizzle-orm/sqlite-core';
import { incomeCategories } from './incomeCategories';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const incomes = convertibleTable('incomes', {
  category_id: integer('category_id')
    .notNull()
    .references(() => incomeCategories.id),
  description: text('description'),
});

export const incomesConverted = convertedTable(incomes, 'incomes_converted');
export const incomesView = convertedView(incomes, incomesConverted, 'incomes_list');
