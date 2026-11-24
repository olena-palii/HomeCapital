import { integer, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';
import { accountStatuses, accountTypes } from './enums';
import { institutions } from './institutions';

/** Where the money of one institution is held: an account or a card of a bank or a broker, or a place of cash. */
export const accounts = baseTable('accounts', {
  institution_id: integer('institution_id')
    .notNull()
    .references(() => institutions.id),
  name: text('name').notNull(),
  /** Null for a multi-currency account. */
  currency: text('currency').references(() => currencies.code),
  type: text('type', { enum: accountTypes }).notNull().default('account'),
  /** The last four digits of the account or card number; null when not set. */
  last_four: text('last_four'),
  status: text('status', { enum: accountStatuses }).notNull().default('active'),
});
