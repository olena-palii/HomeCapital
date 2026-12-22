import { index, integer, text, unique } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { bankAccountKinds, bankProblemKinds, bankProviders } from './enums';
import { institutions } from './institutions';

export const bankConnections = baseTable('bank_connections', {
  provider: text('provider', { enum: bankProviders }).notNull(),
  institution_id: integer('institution_id')
    .notNull()
    .references(() => institutions.id),
  secret_key: text('secret_key').notNull().unique(),
  client_name: text('client_name').notNull(),
  last_sync_at: integer('last_sync_at'),
  last_sync_written: integer('last_sync_written'),
  last_sync_unread: integer('last_sync_unread').notNull().default(0),
  problem_kind: text('problem_kind', { enum: bankProblemKinds }),
  retry_at: integer('retry_at'),
});

export const bankConnectionAccounts = baseTable(
  'bank_connection_accounts',
  {
    connection_id: integer('connection_id')
      .notNull()
      .references(() => bankConnections.id, { onDelete: 'cascade' }),
    provider_account_id: text('provider_account_id').notNull(),
    kind: text('kind', { enum: bankAccountKinds }).notNull(),
    label: text('label').notNull(),
    currency: text('currency'),
    iban: text('iban'),
    last_fours: text('last_fours').notNull(),
    account_id: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    sync_from: text('sync_from').notNull(),
  },
  (t) => [
    unique('bank_connection_accounts_connection_provider_account').on(t.connection_id, t.provider_account_id),
    index('bank_connection_accounts_account_id').on(t.account_id),
  ],
);
