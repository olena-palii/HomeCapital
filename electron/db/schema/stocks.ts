import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';
import { assetClasses, stockStatuses } from './enums';

/** Every stock the records name, with its asset class, the currency it is traded in, and what it is. */
export const stocks = baseTable('stocks', {
  ticker: text('ticker').notNull().unique(),
  asset_class: text('asset_class', { enum: assetClasses }),
  currency: text('currency').references(() => currencies.code),
  description: text('description'),
  /** Set by the app only: `unverified` once the prices source answered that it does not know the ticker. */
  status: text('status', { enum: stockStatuses }).notNull().default('ok'),
});
