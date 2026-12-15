import { index, integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categories } from './categories';
import { approvalActions, approvalSources } from './enums';
import { transactions } from './transactions';

/**
 * One approval: a click on Approve, of one match or for a selection, or what the rules with auto approval did at an
 * import or at the save of a rule. `created_at` is its time.
 */
export const approvals = baseTable('approvals', {
  /** `auto` when a rule with auto approval made it. */
  source: text('source', { enum: approvalSources }).notNull().default('manual'),
});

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
    /** `category` for the answer of a review, `made` otherwise. */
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
  },
  (t) => [
    unique('approval_items_transaction').on(t.transaction_id, t.action),
    index('approval_items_approval').on(t.approval_id),
  ],
);
