import { sql } from 'drizzle-orm';
import { index, integer, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { commissionTypes } from './enums';
import { accounts } from './accounts';
import { transactions } from './transactions';
import { convertibleTable, convertedTable, convertedView } from './baseConverted';
import { feeRecordColumns, feeRecordIndexes } from './feeRecords';

export const commissions = convertibleTable(
  'commissions',
  {
    type: text('type', { enum: commissionTypes }).notNull().default('unknown'),
    investment: integer('investment', { mode: 'boolean' }).notNull().default(false),
    withheld: integer('withheld', { mode: 'boolean' }).notNull().default(true),
    institution_id: integer('institution_id').references(() => institutions.id),
    account_id: integer('account_id').references(() => accounts.id),
    external: integer('external', { mode: 'boolean' }).notNull().default(false),
    description: text('description'),
    transaction_id: integer('transaction_id').references(() => transactions.id),
    refund_of_id: integer('refund_of_id').references((): AnySQLiteColumn => commissions.id, { onDelete: 'set null' }),
    ...feeRecordColumns(),
  },
  (t) => [
    index('commissions_transaction')
      .on(t.transaction_id, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
    ...feeRecordIndexes('commissions', t),
  ],
);

export const commissionsConverted = convertedTable(commissions, 'commissions_converted');
export const commissionsView = convertedView(commissions, commissionsConverted, 'commissions_list');
