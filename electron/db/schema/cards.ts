import { integer, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { currencies } from './currencies';
import { accountStatuses } from './enums';

export const cards = baseTable('cards', {
  account_id: integer('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  currency: text('currency').references(() => currencies.code),
  last_four: text('last_four').notNull(),
  status: text('status', { enum: accountStatuses }).notNull().default('active'),
});
