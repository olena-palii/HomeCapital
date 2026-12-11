import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteView, text, unique } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { origins, transferDirections, transferTypes } from './enums';
import { RATE_MATCHES, convertibleTable, convertedTable, convertedView } from './baseConverted';
import { baseTable } from './base';
import { transactions } from './transactions';

/** One move of money. What was sent and what was received are its sides, in `transfer_sides`. */
export const transfers = baseTable('transfers', {
  type: text('type', { enum: transferTypes }).notNull().default('transfer'),
});

/**
 * A side of a transfer: what was sent from an account (`outgoing`) or what was received on an account (`incoming`),
 * with its own date, amount, and currency. A transfer has at most one side of each direction.
 */
export const transferSides = convertibleTable(
  'transfer_sides',
  {
    transfer_id: integer('transfer_id')
      .notNull()
      .references(() => transfers.id, { onDelete: 'cascade' }),
    direction: text('direction', { enum: transferDirections }).notNull(),
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id),
    description: text('description'),
    /** The transaction the record was made of; none for a record typed by hand. */
    transaction_id: integer('transaction_id').references(() => transactions.id),
  },
  (t) => [
    unique('transfer_sides_direction').on(t.transfer_id, t.direction),
    index('transfer_sides_transaction')
      .on(t.transaction_id, t.direction, t.original_amount, t.created_at)
      .where(sql`${t.transaction_id} is not null`),
  ],
);

export const transferSidesConverted = convertedTable(transferSides, 'transfer_sides_converted');
export const transferSidesView = convertedView(transferSides, transferSidesConverted, 'transfer_sides_list');

/** The columns of a transfer with its two sides side by side; those of a side that does not exist are null. */
const flatColumns = {
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  type: text('type', { enum: transferTypes }).notNull(),
  /** The sent date, or the received date of a transfer without an outgoing side. */
  date: text('date').notNull(),
  outgoing_id: integer('outgoing_id'),
  from_account_id: integer('from_account_id'),
  sent_date: text('sent_date'),
  sent_amount: real('sent_amount'),
  sent_currency: text('sent_currency'),
  sent_description: text('sent_description'),
  sent_transaction_id: integer('sent_transaction_id'),
  incoming_id: integer('incoming_id'),
  to_account_id: integer('to_account_id'),
  received_date: text('received_date'),
  received_amount: real('received_amount'),
  received_currency: text('received_currency'),
  received_description: text('received_description'),
  received_transaction_id: integer('received_transaction_id'),
  /** The place of the transaction of the sent side, or of the received side, among all transactions. */
  transaction_sequence: integer('transaction_sequence'),
};

const flatSelect = sql`t.id, t.created_at, t.updated_at, t.origin, t.type, coalesce(o.date, i.date) as date, o.id as outgoing_id, o.account_id as from_account_id, o.date as sent_date, o.original_amount as sent_amount, o.original_currency as sent_currency, o.description as sent_description, o.transaction_id as sent_transaction_id, i.id as incoming_id, i.account_id as to_account_id, i.date as received_date, i.original_amount as received_amount, i.original_currency as received_currency, i.description as received_description, i.transaction_id as received_transaction_id, x.sequence as transaction_sequence`;
const flatFrom = sql`transfers t left join transfer_sides o on o.transfer_id = t.id and o.direction = 'outgoing' left join transfer_sides i on i.transfer_id = t.id and i.direction = 'incoming' left join transaction_order x on x.transaction_id = coalesce(o.transaction_id, i.transaction_id)`;

/** Transfers, each with its two sides side by side. */
export const transfersFlatView = sqliteView('transfers_flat', flatColumns).as(
  sql`select ${flatSelect} from ${flatFrom}`,
);

/**
 * Transfers with their two sides, once per default currency, with both converted amounts; a side that is not
 * converted has none.
 */
export const transfersView = sqliteView('transfers_list', {
  ...flatColumns,
  currency: text('currency').notNull(),
  sent_converted: real('sent_converted'),
  sent_rate_match: text('sent_rate_match', { enum: RATE_MATCHES }),
  received_converted: real('received_converted'),
  received_rate_match: text('received_rate_match', { enum: RATE_MATCHES }),
}).as(
  sql`select ${flatSelect}, c.currency as currency, oc.amount as sent_converted, oc.rate_match as sent_rate_match, ic.amount as received_converted, ic.rate_match as received_rate_match from ${flatFrom} join (select code as currency from currencies where "default" = 1) c left join transfer_sides_converted oc on oc.source_id = o.id and oc.currency = c.currency left join transfer_sides_converted ic on ic.source_id = i.id and ic.currency = c.currency`,
);
