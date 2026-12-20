import { index, integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categories } from './categories';
import { approvalActions, approvalSources, linkTables } from './enums';
import { transactions } from './transactions';

export const approvals = baseTable('approvals', {
  source: text('source', { enum: approvalSources }).notNull().default('manual'),
});

export type ReplacedItem = {
  approval_id: number;
  action: 'made' | 'category';
  previous_category_id: number | null;
  rules: { id: number; name: string }[];
  edited: boolean;
};

export type ReplacedRecord = {
  table: (typeof linkTables)[number];
  values: Record<string, unknown>;
  direction: 'outgoing' | 'incoming' | null;
  link: { table: (typeof linkTables)[number]; id: number } | null;
  items: ReplacedItem[];
};

export type Replaced = { records: ReplacedRecord[]; ignored: { items: ReplacedItem[] } | null };

export const approvalItems = baseTable(
  'approval_items',
  {
    approval_id: integer('approval_id')
      .notNull()
      .references(() => approvals.id, { onDelete: 'cascade' }),
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    action: text('action', { enum: approvalActions }).notNull().default('made'),
    previous_category_id: integer('previous_category_id').references(() => categories.id, { onDelete: 'set null' }),
    record_key: integer('record_key'),
    rules: text('rules', { mode: 'json' }).$type<{ id: number; name: string }[]>().notNull(),
    written_at: integer('written_at'),
    replaced: text('replaced'),
  },
  (t) => [
    unique('approval_items_transaction').on(t.transaction_id, t.action),
    index('approval_items_approval').on(t.approval_id),
  ],
);
