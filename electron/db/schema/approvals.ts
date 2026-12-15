import { index, integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categories } from './categories';
import { approvalActions, approvalSources, linkTables } from './enums';
import { transactions } from './transactions';

/**
 * One approval: a click on Approve, of one match or for a selection, or what the rules with auto approval did at an
 * import or at the save of a rule. `created_at` is its time.
 */
export const approvals = baseTable('approvals', {
  /** `auto` when a rule with auto approval made it. */
  source: text('source', { enum: approvalSources }).notNull().default('manual'),
});

/** An approval item of a replaced record, as its undo writes it again. */
export type ReplacedItem = {
  approval_id: number;
  action: 'made' | 'category';
  previous_category_id: number | null;
  rules: { id: number; name: string }[];
  /** The user wrote the record after the approval. */
  edited: boolean;
};

/** A record an answer of a review of the bank deleted: its table, its values, and its approval items. */
export type ReplacedRecord = {
  table: (typeof linkTables)[number];
  /** The values its table makes it with, the side of a transfer by its direction. */
  values: Record<string, unknown>;
  direction: 'outgoing' | 'incoming' | null;
  /** The record it was linked to: the expense a refund gave back, or the record a withholding fee was charged on. */
  link: { table: (typeof linkTables)[number]; id: number } | null;
  items: ReplacedItem[];
};

/**
 * What an answer of a review of the bank replaced: the records it deleted, or, of an ignored transaction, the
 * approval items of its Ignore, none when the user ignored it by hand.
 */
export type Replaced = { records: ReplacedRecord[]; ignored: { items: ReplacedItem[] } | null };

/**
 * What an approval did with one transaction: the record it made, Ignore, or the answer of a review, the category of its
 * expense. Written only by `ApprovalService`. A transaction has one item of each action at most, and is told by the
 * answer while it counts. The item counts while the record exists, or, for Ignore, while the transaction is ignored
 * since then: that is worked out on every read, so nothing cleans up after a record deleted by hand.
 */
export const approvalItems = baseTable(
  'approval_items',
  {
    approval_id: integer('approval_id')
      .notNull()
      .references(() => approvals.id, { onDelete: 'cascade' }),
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    /**
     * `category` for the answer of a review of a vacation, `kept` for Keep as is of a review of the bank, `replaced` for
     * an option of such a review, which made the record; `made` otherwise.
     */
    action: text('action', { enum: approvalActions }).notNull().default('made'),
    /** Of `category`: the category the expense had before the answer; null once that category is deleted. */
    previous_category_id: integer('previous_category_id').references(() => categories.id, { onDelete: 'set null' }),
    /** The `id` of the record in `transaction_records`, which no other record ever gets; null for Ignore. */
    record_key: integer('record_key'),
    /** The rules of the match, with their names of then. */
    rules: text('rules', { mode: 'json' }).$type<{ id: number; name: string }[]>().notNull(),
    /**
     * The time of the last write of the record as the approval left it, null for a record not written again since it
     * was made; for Ignore, the time the transaction was ignored. Another time later means the record was changed.
     */
    written_at: integer('written_at'),
    /**
     * Of `replaced`: what the answer deleted, which its undo makes again, as the JSON of `Replaced`; text, as the
     * prepared insert of the items would store a null of a column of JSON as the text `null`.
     */
    replaced: text('replaced'),
  },
  (t) => [
    unique('approval_items_transaction').on(t.transaction_id, t.action),
    index('approval_items_approval').on(t.approval_id),
  ],
);
