import { integer, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';

export const currencies = baseTable('currencies', {
  code: text('code').notNull().unique(),
  name: text('name').notNull().unique(),
  symbol: text('symbol').notNull(),
  default: integer('default', { mode: 'boolean' }).notNull().default(false),
  priority: integer('priority'),
});
