import { integer, text, unique } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';

/**
 * A value the statements of an institution use for an account: the last four digits of a card, a full number, a
 * name such as `E-Money`.
 */
export const accountIdentifiers = baseTable(
  'account_identifiers',
  {
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    value: text('value').notNull(),
  },
  (t) => [unique('account_identifiers_account_value').on(t.account_id, t.value)],
);
