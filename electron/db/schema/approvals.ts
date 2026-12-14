import { index, integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { transactions } from './transactions';

/** One click on Approve: of one match, or of a selection. `created_at` is the time of the approval. */
export const approvals = baseTable('approvals', {
  /** Made by Approve for a selection. */
  batch: integer('batch', { mode: 'boolean' }).notNull(),
});

/**
 * What an approval did with one transaction: the record it made, or Ignore. Written only by `ApprovalService`. The
 * item counts while the record exists, or, for Ignore, while the transaction is ignored since then: that is worked
 * out on every read, so nothing cleans up after a record deleted by hand.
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
    unique('approval_items_transaction').on(t.transaction_id),
    index('approval_items_approval').on(t.approval_id),
  ],
);
