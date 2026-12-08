import { integer, real, text, unique } from 'drizzle-orm/sqlite-core';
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

/**
 * What an account held in one currency before the first operation of a day: where the count of its transactions of
 * that currency begins. One per account and currency.
 */
export const accountStartBalances = baseTable(
  'account_start_balances',
  {
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    currency: text('currency')
      .notNull()
      .references(() => currencies.code),
    /** Below zero for money owed. */
    amount: real('amount').notNull(),
    /** `YYYY-MM-DD`, a date of the bank. */
    date: text('date').notNull(),
  },
  (t) => [unique('account_start_balances_account_currency').on(t.account_id, t.currency)],
);
