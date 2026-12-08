import { sql } from 'drizzle-orm';
import { index, integer, sqliteView, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { ruleActions, ruleTables } from './enums';
import { rules } from './rules';
import { transactions } from './transactions';

/**
 * A candidate: an enabled rule fits a transaction. A row is kept for every transaction a rule fits, whatever its
 * status, so a change of status writes nothing. Written only by `ProposalService`.
 */
export const proposalCandidates = baseTable(
  'proposal_candidates',
  {
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
  },
  (t) => [
    unique('proposal_candidates_pair').on(t.transaction_id, t.rule_id),
    // The candidates of a rule: its refresh, its delete, and the counts of `rules_list`.
    index('proposal_candidates_rule').on(t.rule_id),
  ],
);

/**
 * The candidates that count: of the enabled rules that fit a transaction, those with the highest priority. A rule of
 * a lower priority is left out completely, a rule with several results included.
 */
export const countingCandidatesView = sqliteView('counting_candidates', {
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  rule_id: integer('rule_id').notNull(),
}).as(
  sql`select pc.id, pc.transaction_id, pc.rule_id from proposal_candidates pc join rules r on r.id = pc.rule_id and r.enabled = 1 where r.priority = (select max(o.priority) from proposal_candidates c join rules o on o.id = c.rule_id and o.enabled = 1 where c.transaction_id = pc.transaction_id)`,
);

/**
 * What the candidates that count give each transaction that has a proposal: one not ignored and without
 * records. `results` counts the different results of its rules, and `fewest` the results of the rule with the
 * fewest: the rules agree, offering the same results, when the two are equal, and are a Conflict otherwise. With one
 * result, `action`, `table`, and `result` are its own, and `sure` says whether any of its rules is Sure.
 */
export const transactionProposalsView = sqliteView('transaction_proposals', {
  transaction_id: integer('transaction_id').notNull(),
  results: integer('results').notNull(),
  fewest: integer('fewest').notNull(),
  sure: integer('sure', { mode: 'boolean' }).notNull(),
  action: text('action', { enum: ruleActions }).notNull(),
  table: text('table', { enum: ruleTables }),
  result: text('result').notNull(),
}).as(
  sql`select pc.transaction_id, count(distinct l.key) as results, min((select count(*) from rule_results x where x.rule_id = pc.rule_id)) as fewest, max(r.level = 'sure') as sure, min(l.action) as action, min(l."table") as "table", min(l.label) as result from counting_candidates pc join rules r on r.id = pc.rule_id join rule_result_labels l on l.rule_id = pc.rule_id join transactions t on t.id = pc.transaction_id and t.ignored_at is null where not exists (select 1 from transaction_records tr where tr.transaction_id = pc.transaction_id) group by pc.transaction_id`,
);

/**
 * The kinds of the results, `ignore` or a table, the candidates that count offer each transaction that has a
 * proposal: what the filter Proposal keeps a transaction by when any of its matches is of the kind.
 */
export const transactionProposalKindsView = sqliteView('transaction_proposal_kinds', {
  /** A candidate of the kind, to give every row an id. */
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  kind: text('kind').notNull(),
}).as(
  sql`select min(pc.id) as id, pc.transaction_id, coalesce(x."table", x.action) as kind from counting_candidates pc join rule_results x on x.rule_id = pc.rule_id join transactions t on t.id = pc.transaction_id and t.ignored_at is null where not exists (select 1 from transaction_records tr where tr.transaction_id = pc.transaction_id) group by pc.transaction_id, kind`,
);
