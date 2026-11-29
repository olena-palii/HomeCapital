import { integer, real, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';

export const incomeCategories = baseTable('income_categories', {
  name: text('name').notNull().unique(),
  color: text('color').notNull().default('#2563eb'),
  /** Whether the incomes of the category are passive unless an income says otherwise. */
  passive: integer('passive', { mode: 'boolean' }).notNull().default(false),
});

/** The share of the incomes of a category expected to go to taxes in a year. */
export const incomeCategoryTaxes = baseTable(
  'income_category_taxes',
  {
    category_id: integer('category_id')
      .notNull()
      .references(() => incomeCategories.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    /** From 0 to 100. */
    tax_rate: real('tax_rate').notNull(),
  },
  (t) => [unique('income_category_taxes_category_year').on(t.category_id, t.year)],
);
