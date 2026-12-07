import { integer, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { currencies } from './currencies';
import { accountStatuses } from './enums';

/** A card that leads to an account: the money stays on the account. */
export const cards = baseTable('cards', {
  account_id: integer('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  /** Null for a multi-currency card. */
  currency: text('currency').references(() => currencies.code),
  /** The last four digits of the card number. */
  last_four: text('last_four').notNull(),
  status: text('status', { enum: accountStatuses }).notNull().default('active'),
});
