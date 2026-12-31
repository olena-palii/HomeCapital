import { sql } from 'drizzle-orm';
import { integer, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { cards } from './cards';
import { institutions } from './institutions';
import { rowOrders } from './enums';

export type StoredFormatStep = {
  name: string;
  filters: (
    | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
    | { column: string; condition: 'contains' | 'not-contains'; text: string }
  )[];
  columns: Record<string, string>;
  fixed: Record<string, string>;
  sign: string;
  calculated?: Partial<Record<string, { multiply: string[]; divide?: string[] }>>;
  amount_includes_commission?: boolean;
  commission_paid_by?: string;
};

export const statementFormats = baseTable(
  'statement_formats',
  {
    name: text('name').notNull(),
    institution_id: integer('institution_id')
      .notNull()
      .references(() => institutions.id),
    account_id: integer('account_id').references(() => accounts.id),
    card_id: integer('card_id').references(() => cards.id, { onDelete: 'set null' }),
    header: text('header', { mode: 'json' }).$type<string[]>().notNull(),
    steps: text('steps', { mode: 'json' }).$type<StoredFormatStep[]>().notNull(),
    time_zone: text('time_zone').notNull().default('UTC'),
    row_order: text('row_order', { enum: rowOrders }).notNull().default('auto'),
    last_used_at: integer('last_used_at'),
  },
  (t) => [uniqueIndex('statement_formats_name').on(sql`lower(${t.name})`)],
);
