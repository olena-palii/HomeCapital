import { sql } from 'drizzle-orm';
import { index, integer } from 'drizzle-orm/sqlite-core';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { dividends } from './dividends';
import { incomes } from './incomes';
import { investments } from './investments';
import { cryptoInvestments } from './cryptoInvestments';
import { transfers } from './transfers';

/**
 * The record a commission or a tax was charged on: at most one of the five is set. A deleted record leaves the
 * fee, linked to nothing.
 */
export const feeRecordColumns = () => ({
  income_id: integer('income_id').references(() => incomes.id, { onDelete: 'set null' }),
  transfer_id: integer('transfer_id').references(() => transfers.id, { onDelete: 'set null' }),
  investment_id: integer('investment_id').references(() => investments.id, { onDelete: 'set null' }),
  crypto_investment_id: integer('crypto_investment_id').references(() => cryptoInvestments.id, {
    onDelete: 'set null',
  }),
  dividend_id: integer('dividend_id').references(() => dividends.id, { onDelete: 'set null' }),
});

/**
 * The indexes of the columns that point at the record of a fee: the delete of a record looks for its fees.
 * @param name - the name of the table.
 * @param t - the columns of the table.
 */
export const feeRecordIndexes = (name: string, t: Record<string, SQLiteColumn>) =>
  (['income_id', 'transfer_id', 'investment_id', 'crypto_investment_id', 'dividend_id'] as const).map((column) =>
    index(`${name}_${column.replace(/_id$/, '')}`)
      .on(t[column])
      .where(sql`${t[column]} is not null`),
  );
