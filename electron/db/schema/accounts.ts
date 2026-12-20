import { integer, real, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';
import { accountStatuses } from './enums';
import { institutions } from './institutions';

export const accounts = baseTable('accounts', {
  institution_id: integer('institution_id')
    .notNull()
    .references(() => institutions.id),
  name: text('name').notNull(),
  currency: text('currency').references(() => currencies.code),
  account_number: text('account_number'),
  iban: text('iban'),
  status: text('status', { enum: accountStatuses }).notNull().default('active'),
});

export const accountStartBalances = baseTable(
  'account_start_balances',
  {
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    currency: text('currency')
      .notNull()
      .references(() => currencies.code),
    amount: real('amount').notNull(),
    date: text('date').notNull(),
  },
  (t) => [unique('account_start_balances_account_currency').on(t.account_id, t.currency)],
);
