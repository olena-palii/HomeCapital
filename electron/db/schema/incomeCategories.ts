import { integer, real, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categoryIcons, defaultCategoryIcon } from './enums';

export const incomeCategories = baseTable('income_categories', {
  name: text('name').notNull().unique(),
  color: text('color').notNull().default('#2563eb'),
  icon: text('icon', { enum: categoryIcons }).notNull().default(defaultCategoryIcon),
  passive: integer('passive', { mode: 'boolean' }).notNull().default(false),
});

export const incomeCategoryTaxes = baseTable(
  'income_category_taxes',
  {
    category_id: integer('category_id')
      .notNull()
      .references(() => incomeCategories.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    tax_rate: real('tax_rate').notNull(),
  },
  (t) => [unique('income_category_taxes_category_year').on(t.category_id, t.year)],
);
