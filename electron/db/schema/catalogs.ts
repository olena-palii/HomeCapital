import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';

const catalogColumns = () => ({
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
});

export const countries = baseTable('countries', catalogColumns());
