import { integer } from 'drizzle-orm/sqlite-core';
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
