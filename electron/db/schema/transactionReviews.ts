import { sql } from 'drizzle-orm';
import { integer, sqliteView, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { transactions } from './transactions';

/**
 * An approved transaction the app asks about again, as Vacations fits it since a write of the rule. A row counts
 * only while `open_reviews` has it; one that no longer holds is not read. Written only by `ProposalService`.
 */
export const transactionReviews = baseTable(
  'transaction_reviews',
  {
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
  },
  (t) => [unique('transaction_reviews_transaction').on(t.transaction_id)],
);

const fitColumns = () => ({
  /** The candidate of Vacations. */
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  rule_id: integer('rule_id').notNull(),
  expense_id: integer('expense_id').notNull(),
  /** The category the expense has. */
  category_id: integer('category_id').notNull(),
  /** The result category of Vacations. */
  result_category_id: integer('result_category_id').notNull(),
});

/**
 * The approved transactions Vacations fits: it is enabled with a result category, has a candidate for the
 * transaction, whose one record is an expense that is not a linked refund, of one of the categories of the rule and
 * not of its result category.
 */
export const vacationFitsView = sqliteView('vacation_fits', fitColumns()).as(
  sql`select pc.id, pc.transaction_id, pc.rule_id, e.id as expense_id, e.category_id, rr.category_id as result_category_id from rules r join rule_results rr on rr.rule_id = r.id join proposal_candidates pc on pc.rule_id = r.id and pc.target_transaction_id is null join transactions t on t.id = pc.transaction_id and t.ignored_at is null join expenses e on e.transaction_id = pc.transaction_id and e.refund_of_id is null and e.category_id <> rr.category_id join rule_categories rc on rc.rule_id = r.id and rc.category_id = e.category_id where r.kind = 'vacation' and r.enabled = 1 and exists (select 1 from transaction_records x where x.transaction_id = pc.transaction_id and x."table" = 'expenses' and x.record_id = e.id and round(x.adds, 2) = round(t.original_amount, 2)) and not exists (select 1 from transaction_records x where x.transaction_id = pc.transaction_id and not (x."table" = 'expenses' and x.record_id = e.id))`,
);

/**
 * The reviews that are open: the rows of `transaction_reviews` whose transaction Vacations still fits. The only
 * place that says whether a review is open.
 */
export const openReviewsView = sqliteView('open_reviews', fitColumns()).as(
  sql`select f.id, f.transaction_id, f.rule_id, f.expense_id, f.category_id, f.result_category_id from transaction_reviews tr cross join vacation_fits f on f.transaction_id = tr.transaction_id`,
);
