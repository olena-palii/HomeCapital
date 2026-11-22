import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';

/** Columns of a fixed catalog the app provides: a unique code and its name. */
const catalogColumns = () => ({
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
});

/** ISO 3166-1 alpha-2 countries with their English names. */
export const countries = baseTable('countries', catalogColumns());

/** Brokers of dividends. */
export const brokers = baseTable('brokers', catalogColumns());
