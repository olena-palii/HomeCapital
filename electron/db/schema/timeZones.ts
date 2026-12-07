import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { countries } from './catalogs';

/** The time zones of the tz database by their IANA names, with their countries: a fixed catalog the app provides. */
export const timeZones = baseTable('time_zones', {
  name: text('name').notNull().unique(),
  /** None for `UTC`. */
  country_code: text('country_code').references(() => countries.code),
});
