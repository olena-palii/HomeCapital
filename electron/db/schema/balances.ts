import { integer, text } from 'drizzle-orm/sqlite-core';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const balances = convertibleTable('balances', {
  name: text('name').notNull(),
  cash: integer('cash', { mode: 'boolean' }).notNull().default(false),
  description: text('description'),
});

export const balancesConverted = convertedTable(balances, 'balances_converted');
export const balancesView = convertedView(balances, balancesConverted, 'balances_list');
