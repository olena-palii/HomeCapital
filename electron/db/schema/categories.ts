import { integer, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { transactionTypes } from './enums';

export const categories = baseTable('categories', {
  name: text('name').notNull().unique(),
  mandatory: integer('mandatory', { mode: 'boolean' }).notNull().default(false),
  regular: integer('regular', { mode: 'boolean' }).notNull().default(false),
  type: text('type', { enum: transactionTypes }).notNull().default('expenses'),
  color: text('color').notNull().default('#2563eb'),
});
