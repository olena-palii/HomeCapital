import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { countries } from './catalogs';

export const timeZones = baseTable('time_zones', {
  name: text('name').notNull().unique(),
  country_code: text('country_code').references(() => countries.code),
});
