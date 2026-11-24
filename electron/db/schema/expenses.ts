import { integer, text } from 'drizzle-orm/sqlite-core';
import { categories } from './categories';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const expenses = convertibleTable('expenses', {
  category_id: integer('category_id')
    .notNull()
    .references(() => categories.id),
  mandatory: integer('mandatory', { mode: 'boolean' }).notNull().default(false),
  regular: integer('regular', { mode: 'boolean' }).notNull().default(false),
  subscription: integer('subscription', { mode: 'boolean' }).notNull().default(false),
  description: text('description'),
});

export const expensesConverted = convertedTable(expenses, 'expenses_converted');
export const expensesView = convertedView(expenses, expensesConverted, 'expenses_list');
