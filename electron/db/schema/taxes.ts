import { sql } from 'drizzle-orm';
import { integer, text } from 'drizzle-orm/sqlite-core';
import { countries } from './catalogs';
import { taxTypes } from './enums';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const taxes = convertibleTable('taxes', {
  /** Null when the tax has no country. */
  country: text('country').references(() => countries.code),
  type: text('type', { enum: taxTypes }).notNull().default('unknown'),
  /** The year the tax was paid for; null when it is the year of its date. */
  year: integer('year'),
  /** The year the tax was paid for, or the year of its date: computed by the database, never written. */
  tax_year: integer('tax_year')
    .notNull()
    .generatedAlwaysAs(sql`coalesce("year", cast(strftime('%Y', "date") as integer))`, { mode: 'virtual' }),
  description: text('description'),
});

export const taxesConverted = convertedTable(taxes, 'taxes_converted');
export const taxesView = convertedView(taxes, taxesConverted, 'taxes_list');
