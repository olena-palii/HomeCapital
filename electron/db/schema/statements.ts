import { sql } from 'drizzle-orm';
import { check, integer, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';

/**
 * A period of an account that was imported from a statement file; `created_at` is the day of the import. No
 * transaction points at it: it only says which periods of an account are covered.
 */
export const statements = baseTable(
  'statements',
  {
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    file_name: text('file_name').notNull(),
    period_from: text('period_from').notNull(),
    period_to: text('period_to').notNull(),
  },
  (t) => [check('statements_period', sql`${t.period_to} >= ${t.period_from}`)],
);
