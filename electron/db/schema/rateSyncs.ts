import { text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';

/** Days the rates source answered a request for, per directed pair, as ranges that neither touch nor overlap. */
export const rateSyncs = baseTable(
  'rate_syncs',
  {
    from_currency: text('from_currency')
      .notNull()
      .references(() => currencies.code),
    to_currency: text('to_currency')
      .notNull()
      .references(() => currencies.code),
    synced_from: text('synced_from').notNull(),
    synced_to: text('synced_to').notNull(),
  },
  (t) => [unique('rate_syncs_pair_from').on(t.from_currency, t.to_currency, t.synced_from)],
);
