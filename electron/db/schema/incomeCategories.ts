import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';

export const incomeCategories = baseTable('income_categories', {
  name: text('name').notNull().unique(),
  color: text('color').notNull().default('#2563eb'),
});
