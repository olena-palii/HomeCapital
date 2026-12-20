import { sql } from 'drizzle-orm';
import { index, integer } from 'drizzle-orm/sqlite-core';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { dividends } from './dividends';
import { incomes } from './incomes';
import { investments } from './investments';
import { cryptoInvestments } from './cryptoInvestments';
import { transfers } from './transfers';

export const feeRecordColumns = () => ({
  income_id: integer('income_id').references(() => incomes.id, { onDelete: 'set null' }),
  transfer_id: integer('transfer_id').references(() => transfers.id, { onDelete: 'set null' }),
  investment_id: integer('investment_id').references(() => investments.id, { onDelete: 'set null' }),
  crypto_investment_id: integer('crypto_investment_id').references(() => cryptoInvestments.id, {
    onDelete: 'set null',
  }),
  dividend_id: integer('dividend_id').references(() => dividends.id, { onDelete: 'set null' }),
});

export const feeRecordIndexes = (name: string, t: Record<string, SQLiteColumn>) =>
  (['income_id', 'transfer_id', 'investment_id', 'crypto_investment_id', 'dividend_id'] as const).map((column) =>
    index(`${name}_${column.replace(/_id$/, '')}`)
      .on(t[column])
      .where(sql`${t[column]} is not null`),
  );
