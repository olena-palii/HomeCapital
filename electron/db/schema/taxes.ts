import { sql } from 'drizzle-orm';
import { index, integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { countries } from './catalogs';
import { taxBases, taxTypes } from './enums';
import { accounts } from './accounts';
import { transactions } from './transactions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';
import { feeRecordColumns, feeRecordIndexes } from './feeRecords';

export const taxes = convertibleTable(
  'taxes',
  {
    country: text('country').references(() => countries.code),
    type: text('type', { enum: taxTypes }).notNull().default('unknown'),
    base: text('base', { enum: taxBases }).notNull().default('unknown'),
    withheld: integer('withheld', { mode: 'boolean' }).notNull().default(false),
    year: integer('year'),
    tax_year: integer('tax_year')
      .notNull()
      .generatedAlwaysAs(sql`coalesce("year", cast(strftime('%Y', "date") as integer))`, { mode: 'virtual' }),
    account_id: integer('account_id').references(() => accounts.id),
    external: integer('external', { mode: 'boolean' }).notNull().default(false),
    description: text('description'),
    transaction_id: integer('transaction_id').references(() => transactions.id),
    refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => taxes.id, { onDelete: 'set null' }),
    ...feeRecordColumns(),
  },
  (t) => [
    index('taxes_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
    ...feeRecordIndexes('taxes', t),
  ],
);

export const taxesConverted = convertedTable(taxes, 'taxes_converted');
export const taxesView = convertedView(taxes, taxesConverted, 'taxes_list');
