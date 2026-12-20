import { text } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { currencies } from './currencies';
import { assetClasses, stockStatuses } from './enums';

export const stocks = baseTable('stocks', {
  ticker: text('ticker').notNull().unique(),
  asset_class: text('asset_class', { enum: assetClasses }),
  currency: text('currency').references(() => currencies.code),
  description: text('description'),
  sync_symbol: text('sync_symbol'),
  status: text('status', { enum: stockStatuses }).notNull().default('ok'),
});
