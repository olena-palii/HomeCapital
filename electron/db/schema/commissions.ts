import { text } from 'drizzle-orm/sqlite-core';
import { commissionTypes } from './enums';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';

export const commissions = convertibleTable('commissions', {
  type: text('type', { enum: commissionTypes }).notNull().default('other'),
  description: text('description'),
});

export const commissionsConverted = convertedTable(commissions, 'commissions_converted');
export const commissionsView = convertedView(commissions, commissionsConverted, 'commissions_list');
