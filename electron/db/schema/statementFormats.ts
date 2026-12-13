import { sql } from 'drizzle-orm';
import { integer, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { baseTable } from './base';
import { cards } from './cards';
import { institutions } from './institutions';
import { rowOrders } from './enums';

/** A step of a statement format as it is stored: the shape of `FormatStep` of the renderer. */
export type StoredFormatStep = {
  name: string;
  filters: (
    | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
    | { column: string; condition: 'contains' | 'not-contains'; text: string }
  )[];
  columns: Record<string, string>;
  fixed: Record<string, string>;
  sign: string;
  /** The amount of a row includes its commission; absent is false. */
  amount_includes_commission?: boolean;
  /** Who paid that commission, `other-side`; absent is the account of the row. */
  commission_paid_by?: string;
};

/**
 * How the files of one kind of one institution are read: the header of the table and its steps. A format is stored
 * and replaced whole, so its header and steps are JSON values.
 */
export const statementFormats = baseTable(
  'statement_formats',
  {
    name: text('name').notNull(),
    institution_id: integer('institution_id')
      .notNull()
      .references(() => institutions.id),
    /** The account of the file; null while the rows name their accounts. */
    account_id: integer('account_id').references(() => accounts.id),
    /** The card of the file: a card of its account; null without one, also once the card is deleted. */
    card_id: integer('card_id').references(() => cards.id, { onDelete: 'set null' }),
    header: text('header', { mode: 'json' }).$type<string[]>().notNull(),
    steps: text('steps', { mode: 'json' }).$type<StoredFormatStep[]>().notNull(),
    /** The zone the files write their dates and times in: a name of the catalog `time_zones`. */
    time_zone: text('time_zone').notNull().default('UTC'),
    /** Which end of the files is the oldest row: `auto` reads it from the dates of the first and the last row. */
    row_order: text('row_order', { enum: rowOrders }).notNull().default('auto'),
    /** When a statement was last imported by the format, in seconds since the epoch. */
    last_used_at: integer('last_used_at'),
  },
  (t) => [uniqueIndex('statement_formats_name').on(sql`lower(${t.name})`)],
);
