import { real, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';

export const rates = baseTable(
  'rates',
  {
    date: text('date').notNull(),
    from_currency: text('from_currency')
      .notNull()
      .references(() => currencies.code),
    to_currency: text('to_currency')
      .notNull()
      .references(() => currencies.code),
    rate: real('rate').notNull(),
  },
  (t) => [unique('rates_pair_date').on(t.from_currency, t.to_currency, t.date)],
);
