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
    /** Null when the tax has no country. */
    country: text('country').references(() => countries.code),
    type: text('type', { enum: taxTypes }).notNull().default('unknown'),
    /** What the tax was charged on; a tax linked to a record takes it from the record. */
    base: text('base', { enum: taxBases }).notNull().default('unknown'),
    /** True for a tax that was withheld from a payment when it was made: only such a tax is linked to a record. */
    withheld: integer('withheld', { mode: 'boolean' }).notNull().default(false),
    /** The year the tax was paid for; null when it is the year of its date. */
    year: integer('year'),
    /** The year the tax was paid for, or the year of its date: computed by the database, never written. */
    tax_year: integer('tax_year')
      .notNull()
      .generatedAlwaysAs(sql`coalesce("year", cast(strftime('%Y', "date") as integer))`, { mode: 'virtual' }),
    /** The account the money left or reached; null for Unknown. An account that records point at is not deleted. */
    account_id: integer('account_id').references(() => accounts.id),
    /** True for a tax taken before the money reached any account: it has no account and is always withheld. */
    external: integer('external', { mode: 'boolean' }).notNull().default(false),
    description: text('description'),
    /** The transaction the record was made of; none for a record typed by hand. */
    transaction_id: integer('transaction_id').references(() => transactions.id),
    /** The record of this table a refund gives back; a deleted original leaves the refund, linked to nothing. */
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
