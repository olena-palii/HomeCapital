import { integer, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categoryIcons, defaultCategoryIcon } from './enums';

export const categories = baseTable('categories', {
  name: text('name').notNull().unique(),
  mandatory: integer('mandatory', { mode: 'boolean' }).notNull().default(false),
  regular: integer('regular', { mode: 'boolean' }).notNull().default(false),
  color: text('color').notNull().default('#2563eb'),
  icon: text('icon', { enum: categoryIcons }).notNull().default(defaultCategoryIcon),
});
