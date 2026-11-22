import { text } from 'drizzle-orm/sqlite-core';
import { countries } from './catalogs';
import { taxTypes } from './enums';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const taxes = convertibleTable('taxes', {
  /** Null when the tax has no country. */
  country: text('country').references(() => countries.code),
  type: text('type', { enum: taxTypes }).notNull().default('other'),
  description: text('description'),
});

export const taxesConverted = convertedTable(taxes, 'taxes_converted');
export const taxesView = convertedView(taxes, taxesConverted, 'taxes_list');
