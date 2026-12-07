import { integer, text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';
import { accountStatuses } from './enums';
import { institutions } from './institutions';

/** Where the money of one institution is held: an account of a bank, a broker, or an exchange, or a place of cash. */
export const accounts = baseTable('accounts', {
  institution_id: integer('institution_id')
    .notNull()
    .references(() => institutions.id),
  name: text('name').notNull(),
  /** Null for a multi-currency account. */
  currency: text('currency').references(() => currencies.code),
  /** The number of the account as the institution writes it; null when not set. */
  account_number: text('account_number'),
  /** The IBAN of the account as typed; null when not set. */
  iban: text('iban'),
  status: text('status', { enum: accountStatuses }).notNull().default('active'),
});
