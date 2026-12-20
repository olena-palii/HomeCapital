import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, sqliteView, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { proposalLevels, ruleActions, ruleLevels, ruleTables } from './enums';
import { debts } from './debts';
import { rules } from './rules';
import { transactions } from './transactions';

export const proposalCandidates = baseTable(
  'proposal_candidates',
  {
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    target_transaction_id: integer('target_transaction_id').references(() => transactions.id, {
      onDelete: 'cascade',
    }),
    target_debt_id: integer('target_debt_id').references(() => debts.id, { onDelete: 'cascade' }),
    level: text('level', { enum: ruleLevels }),
    same_row: integer('same_row', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    uniqueIndex('proposal_candidates_pair')
      .on(t.transaction_id, t.rule_id)
      .where(sql`${t.target_transaction_id} is null and ${t.target_debt_id} is null`),
    uniqueIndex('proposal_candidates_debt_pair')
      .on(t.transaction_id, t.rule_id, t.target_debt_id)
      .where(sql`${t.target_debt_id} is not null`),
    index('proposal_candidates_debt').on(t.target_debt_id),
    uniqueIndex('proposal_candidates_target_pair')
      .on(t.transaction_id, t.rule_id, t.target_transaction_id)
      .where(sql`${t.target_transaction_id} is not null`),
    index('proposal_candidates_rule').on(t.rule_id),
    index('proposal_candidates_transaction').on(t.transaction_id),
    index('proposal_candidates_target').on(t.target_transaction_id),
  ],
);

const shortDate = (column: string) =>
  `cast(strftime('%d', ${column}) as integer) || ' ' || case strftime('%m', ${column}) when '01' then 'Jan' when '02' then 'Feb' when '03' then 'Mar' when '04' then 'Apr' when '05' then 'May' when '06' then 'Jun' when '07' then 'Jul' when '08' then 'Aug' when '09' then 'Sep' when '10' then 'Oct' when '11' then 'Nov' else 'Dec' end`;

export const transactionStatesView = sqliteView('transaction_states', {
  id: integer('id').notNull(),
  ignored: integer('ignored', { mode: 'boolean' }).notNull(),
  records: integer('records').notNull(),
  record_table: text('record_table'),
  approved: integer('approved', { mode: 'boolean' }).notNull(),
  free: integer('free', { mode: 'boolean' }).notNull(),
  expense_left: real('expense_left'),
  record_part: text('record_part'),
  date_part: text('date_part').notNull(),
}).as(
  sql.raw(
    `select t.id, t.ignored_at is not null as ignored, coalesce(r.records, 0) as records, case when r.records = 1 then r."table" end as record_table, t.ignored_at is null and coalesce(r.records, 0) > 0 and round(r.linked, 2) = round(t.original_amount, 2) as approved, t.ignored_at is null and (r.records is null or (r.records = 1 and r."table" = 'transfers' and round(r.linked, 2) = round(t.original_amount, 2) and (select count(*) from transfer_sides s where s.transfer_id = r.record_id) = 1)) as free, case when e.original_amount > 0 then e.original_amount - coalesce((select sum(-x.original_amount) from expenses x where x.refund_of_id = e.id and x.original_amount < 0 and x.original_currency = e.original_currency), 0) end as expense_left, case when r.records = 1 then case r."table" when 'expenses' then 'Expense · ' || coalesce(cat.name, '') when 'incomes' then 'Income · ' || coalesce(ic.name, '') when 'dividends' then 'Dividend' when 'transfers' then 'Transfer' when 'investments' then 'Investment' when 'crypto_investments' then 'Crypto Investment' when 'taxes' then 'Tax' when 'debt_records' then 'Debt' else 'Commission' end end as record_part, ${shortDate('t.date')} as date_part from transactions t left join transaction_record_totals r on r.transaction_id = t.id left join expenses e on r.records = 1 and r."table" = 'expenses' and e.id = r.record_id left join categories cat on cat.id = e.category_id left join incomes inc on r.records = 1 and r."table" = 'incomes' and inc.id = r.record_id left join income_categories ic on ic.id = inc.category_id`,
  ),
);

const sourceColumns = () => ({
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  rule_id: integer('rule_id').notNull(),
  kind: text('kind').notNull(),
  priority: integer('priority').notNull(),
  rule_level: text('rule_level', { enum: ruleLevels }).notNull(),
  result_count: integer('result_count').notNull(),
  target_id: integer('target_id'),
  exact: integer('exact', { mode: 'boolean' }),
  level: text('level', { enum: ruleLevels }),
  same_row: integer('same_row', { mode: 'boolean' }).notNull(),
  certain: integer('certain'),
  label: text('label'),
  suffix: text('suffix'),
  takes_transfer: integer('takes_transfer', { mode: 'boolean' }).notNull(),
  takes_commission: integer('takes_commission', { mode: 'boolean' }).notNull(),
  takes_tax: integer('takes_tax', { mode: 'boolean' }).notNull(),
  target_debt_id: integer('target_debt_id'),
});

export const baseCandidatesSql = (candidates: string) =>
  `select id, transaction_id, rule_id, kind, priority, rule_level, result_count, target_id, exact, case when exact and sum(exact and free) over (partition by case when free then 0 else rule_id end, target_id) > (exact and free) then 'suggestion' else level end as level, same_row, certain, label, suffix, takes_transfer, takes_commission, takes_tax, target_debt_id from (select * from (select pc.id, pc.transaction_id, pc.rule_id, case when r.kind = 'cash' then 'transfer' else r.kind end as kind, r.priority, r.level as rule_level, coalesce(ri.result_count, 0) as result_count, pc.target_transaction_id as target_id, pc.level = 'sure' as exact, pc.level, pc.same_row, null as certain, case when r.kind in ('transfer', 'cash') then 'Transfer ' || case when t.original_amount < 0 then 'to ' else 'from ' end || ti.name || ' ' || ta.name when r.kind = 'debt' then 'Repayment of ' || d.name end as label, null as suffix, coalesce(ri.takes_transfer, 0) as takes_transfer, coalesce(ri.takes_commission, 0) as takes_commission, coalesce(ri.takes_tax, 0) as takes_tax, r.kind in ('transfer', 'cash') as free, max(r.kind in ('transfer', 'cash') and coalesce(pc.same_row, 0)) over (partition by pc.target_transaction_id) as target_row, max(r.kind in ('transfer', 'cash') and coalesce(pc.same_row, 0)) over (partition by pc.transaction_id) as own_row, pc.target_debt_id from ${candidates} pc join rules r on r.id = pc.rule_id and r.enabled = 1 and r.kind in ('custom', 'transfer', 'cash', 'debt') left join (select rule_id, count(*) as result_count, max("table" = 'transfers') as takes_transfer, max("table" = 'commissions') as takes_commission, max("table" = 'taxes') as takes_tax from rule_results group by rule_id) ri on ri.rule_id = r.id join transactions t on t.id = pc.transaction_id join transaction_states ss on ss.id = pc.transaction_id and (ss.free or ((ss.ignored or ss.records = 1) and pc.transaction_id in (select transaction_id from transaction_reviews where reason = 'bank'))) left join transaction_states s on s.id = pc.target_transaction_id left join transactions x on x.id = pc.target_transaction_id left join accounts ta on ta.id = x.account_id left join institutions ti on ti.id = ta.institution_id left join debts d on d.id = pc.target_debt_id where r.kind in ('custom', 'debt') or s.free) where not (free and not coalesce(same_row, 0) and (target_row or own_row)))`;

export const baseCandidatesView = sqliteView('base_candidates', sourceColumns()).as(
  sql.raw(baseCandidatesSql('proposal_candidates')),
);

const optionColumns = () => ({
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  rule_id: integer('rule_id').notNull(),
  with_rule_id: integer('with_rule_id'),
  position: integer('position').notNull(),
  key: text('key').notNull(),
  action: text('action', { enum: ruleActions }).notNull(),
  table: text('table', { enum: ruleTables }),
  kind: text('kind').notNull(),
  label: text('label').notNull(),
  level: text('level', { enum: ruleLevels }).notNull(),
  target_id: integer('target_id'),
  target_debt_id: integer('target_debt_id'),
  priority: integer('priority').notNull(),
  options: integer('options').notNull(),
});

export const countingOptions = (source: string, candidates = 'proposal_candidates') =>
  [
    `with s1 as (select * from (select c.*, max(c.kind in ('commission', 'tax') and c.same_row) over w as any_row from ${source} c window w as (partition by c.transaction_id, c.rule_id)) where not (kind in ('commission', 'tax') and not same_row and any_row))`,
    `s2 as (select * from (select c.*, max(c.certain) over w as any_certain from s1 c window w as (partition by c.transaction_id, c.rule_id)) where not (coalesce(certain, 1) = 0 and coalesce(any_certain, 0) = 1))`,
    `s3 as (select * from (select c.*, max(c.exact) over w as any_exact from s2 c window w as (partition by c.transaction_id, c.rule_id)) where not (kind <> 'custom' and not exact and any_exact))`,
    `s4 as (select c.*, max(c.kind = 'transfer') over w as has_transfer, max(c.kind = 'commission') over w as has_commission, max(c.kind = 'tax') over w as has_tax, max(c.kind = 'custom' and c.takes_transfer) over w as want_transfer, max(c.kind = 'custom' and c.takes_commission) over w as want_commission, max(c.kind = 'custom' and c.takes_tax) over w as want_tax from s3 c window w as (partition by c.transaction_id))`,
    `s5 as (select c.*, c.kind = 'custom' and ((c.takes_transfer and c.has_transfer) or (c.takes_commission and c.has_commission) or (c.takes_tax and c.has_tax)) as taking, case c.kind when 'transfer' then c.want_transfer when 'commission' then c.want_commission when 'tax' then c.want_tax else 0 end as taken from s4 c)`,
    `s6 as (select c.*, max((c.kind <> 'custom' and c.level = 'sure') or (c.kind = 'custom' and c.rule_level = 'sure' and c.result_count = 1 and not c.taking)) over (partition by c.transaction_id) as any_sure from s5 c)`,
    `options as (select u.id, u.transaction_id, u.rule_id, case when k.own then b.rule_id else vv.rule_id end as with_rule_id, case when k.own then l.position else -1 end as position, case when not k.own then vv.key when b.target_id is null then l.key else l.key || '|' || b.target_id end as key, case when k.own then l.action else vv.action end as action, case when k.own then l."table" else vv."table" end as "table", case when k.own then l.kind else vv.kind end as kind, case when not k.own then vv.label when b.target_id is null then l.label when l."table" = 'transfers' then b.label else l.label || b.suffix end as label, case when b.target_id is null then u.rule_level when b.level = 'sure' then 'sure' when b.exact then 'suggestion' else u.rule_level end as level, b.target_id, null as target_debt_id, max(u.priority, coalesce(max(b.priority) over (partition by u.transaction_id, u.rule_id), u.priority)) as priority from s6 u join rule_result_labels l on l.rule_id = u.rule_id left join s6 b on b.transaction_id = u.transaction_id and b.kind = case l."table" when 'transfers' then 'transfer' when 'commissions' then 'commission' when 'taxes' then 'tax' end join (select 1 as own union all select 0) k left join (select rc.category_id, vr.id as rule_id, vl.category_id as result_id, vl.key, vl.action, vl."table", vl.kind, vl.label from rule_categories rc join rules vr on vr.id = rc.rule_id and vr.kind = 'vacation' and vr.enabled = 1 join rule_result_labels vl on vl.rule_id = vr.id) vv on not k.own and l."table" = 'expenses' and vv.category_id = l.category_id where u.kind = 'custom' and (k.own or (vv.rule_id is not null and exists (select 1 from ${candidates} v where v.rule_id = vv.rule_id and v.transaction_id = u.transaction_id) and not exists (select 1 from rule_results x left join rule_categories xc on xc.rule_id = vv.rule_id and xc.category_id = x.category_id where x.rule_id = u.rule_id and x."table" = 'expenses' and (x.category_id = vv.result_id or (xc.id is not null and x.position < l.position))))) union all select b.id, b.transaction_id, b.rule_id, null, 0, 'builtin|' || b.rule_id || '|' || coalesce(b.target_id, 'debt' || b.target_debt_id), 'create', case b.kind when 'transfer' then 'transfers' when 'refund' then 'expenses' when 'commission' then 'commissions' when 'debt' then 'debts' else 'taxes' end, case b.kind when 'transfer' then 'transfers' when 'refund' then 'refunds' when 'commission' then 'commissions' when 'debt' then 'debts' else 'taxes' end, b.label, b.level, b.target_id, b.target_debt_id, b.priority from s6 b where b.kind <> 'custom' and not b.taken and (b.exact or not b.any_sure))`,
    `ranked as (select o.*, max(o.priority) over (partition by o.transaction_id) as top from options o) select id, transaction_id, rule_id, with_rule_id, position, key, action, "table", kind, label, level, target_id, target_debt_id, priority, count(*) over (partition by transaction_id, rule_id) as options from ranked where priority = top`,
  ].join(', ');

export const baseOptionsSql = (base: string, candidates: string) =>
  countingOptions(
    `(select * from ${base} where transaction_id in (select pc.target_transaction_id from ${candidates} pc join rules r on r.id = pc.rule_id and r.enabled = 1 and r.kind in ('refund', 'commission', 'tax')))`,
    candidates,
  );

export const baseProposalsSql = (options: string) =>
  `select transaction_id, count(distinct key) as results, min(options) as fewest, max(options = 1 and level = 'sure') as sure, min("table") as "table", min(label) as result from ${options} group by transaction_id`;

export const linkedCandidatesSql = (base: string, proposals: string, candidates: string) =>
  `select * from ${base} union all select id, transaction_id, rule_id, kind, priority, rule_level, result_count, target_id, exact, level, same_row, certain, case kind when 'refund' then 'Refund of ' || coalesce(part, 'purchase, ' || date_part) when 'commission' then 'Commission of ' || coalesce(part, 'operation, ' || date_part) else 'Tax of ' || coalesce(part, 'income, ' || date_part) end as label, ' of ' || coalesce(part, case kind when 'commission' then 'operation, ' else 'income, ' end || date_part) as suffix, 0 as takes_transfer, 0 as takes_commission, 0 as takes_tax, null as target_debt_id from (select *, case when fit_record then 1 when pending and own_sure and own_fit then 1 when pending and not coalesce(own_sure, 0) then 0 end as certain, case when fit_record then record_part when pending and own_sure and own_fit then case when own_table = 'transfers' then 'Transfer' else own_result end end as part from (select pc.id, pc.transaction_id, pc.rule_id, r.kind, r.priority, r.level as rule_level, 0 as result_count, pc.target_transaction_id as target_id, pc.level = 'sure' as exact, pc.level, pc.same_row, s.date_part, s.record_part, bp."table" as own_table, bp.result as own_result, s.approved and s.records = 1 and case r.kind when 'refund' then s.record_table = 'expenses' and round(s.expense_left + coalesce((select sum(-x.original_amount) from expenses x join expenses o on o.id = x.refund_of_id where x.transaction_id = pc.transaction_id and o.transaction_id = pc.target_transaction_id and x.original_amount < 0 and x.original_currency = o.original_currency), 0), 2) >= round(abs(t.original_amount), 2) when 'commission' then s.record_table in ('incomes', 'transfers', 'investments', 'crypto_investments', 'dividends') else s.record_table in ('dividends', 'incomes') end as fit_record, not s.ignored and s.records = 0 as pending, bp.results = 1 and bp.sure as own_sure, case r.kind when 'refund' then bp."table" = 'expenses' when 'commission' then bp."table" in ('incomes', 'transfers', 'investments', 'crypto_investments', 'dividends') else bp."table" in ('dividends', 'incomes') end as own_fit from ${candidates} pc join rules r on r.id = pc.rule_id and r.enabled = 1 and r.kind in ('refund', 'commission', 'tax') join transactions t on t.id = pc.transaction_id join transaction_states own on own.id = pc.transaction_id and ((not own.ignored and own.records = 0) or ((own.ignored or own.records = 1) and pc.transaction_id in (select transaction_id from transaction_reviews where reason = 'bank'))) join transaction_states s on s.id = pc.target_transaction_id left join ${proposals} bp on bp.transaction_id = pc.target_transaction_id)) where certain is not null`;

export const baseOptionsView = sqliteView('base_options', optionColumns()).as(
  sql.raw(baseOptionsSql('base_candidates', 'proposal_candidates')),
);

export const baseProposalsView = sqliteView('base_proposals', {
  transaction_id: integer('transaction_id').notNull(),
  results: integer('results').notNull(),
  fewest: integer('fewest').notNull(),
  sure: integer('sure', { mode: 'boolean' }).notNull(),
  table: text('table', { enum: ruleTables }),
  result: text('result').notNull(),
}).as(sql.raw(baseProposalsSql('base_options')));

export const linkedCandidatesView = sqliteView('linked_candidates', sourceColumns()).as(
  sql.raw(linkedCandidatesSql('base_candidates', 'base_proposals', 'proposal_candidates')),
);

export const REVIEW_OPTIONS = `select v.id, v.transaction_id, v.rule_id, null as with_rule_id, k.place - 1 as position, case k.place when 0 then l.key else 'create|expenses|' || v.category_id || '|||||' end as key, 'create' as action, 'expenses' as "table", 'expenses' as kind, case k.place when 0 then l.label else 'Expense · ' || c.name end as label, 'suggestion' as level, null as target_id, null as target_debt_id, 0 as priority, 2 as options from open_reviews v join rule_result_labels l on l.rule_id = v.rule_id join categories c on c.id = v.category_id join (select 0 as place union all select 1) k where v.reason = 'vacation'`;

export const KEEP_KEY = 'keep|';

const BANK_REVIEW_TRANSACTIONS = `(select transaction_id from transaction_reviews where reason = 'bank')`;

export const REVIEWED_OPTIONS = 1000;

export function replacing(text: string, from: string | RegExp, to: string): string {
  const replaced = text.replace(from, to);
  if (replaced === text) throw new Error(`SQL to replace not found: ${String(from)}`);
  return replaced;
}

export const reviewedOptions = (source: string, candidates = 'proposal_candidates', scope?: string) => {
  const inScope = (column: string) => (scope ? ` and ${column} in ${scope}` : '');
  const counted = replacing(
    countingOptions(source, candidates),
    'count(*) over (partition by transaction_id, rule_id) as options from ranked where priority = top',
    `case when transaction_id in ${BANK_REVIEW_TRANSACTIONS} then ${REVIEWED_OPTIONS} else count(*) over (partition by transaction_id, rule_id) end as options from ranked where priority = top${inScope('transaction_id')}`,
  );
  const vacation = replacing(
    REVIEW_OPTIONS,
    '2 as options',
    `case when v.transaction_id in ${BANK_REVIEW_TRANSACTIONS} then ${REVIEWED_OPTIONS} else 2 end as options`,
  );
  return [
    counted,
    `${vacation} and not (k.place = 1 and v.transaction_id in ${BANK_REVIEW_TRANSACTIONS})${inScope('v.transaction_id')}`,
    `select -r.transaction_id as id, r.transaction_id, (select min(id) from rules) as rule_id, null as with_rule_id, 0 as position, '${KEEP_KEY}' || r.transaction_id as key, case when s.ignored then 'ignore' else 'create' end as action, s.record_table as "table", coalesce(s.record_table, 'ignore') as kind, case when s.ignored then 'Ignore' else coalesce(s.record_part, '') end as label, 'suggestion' as level, null as target_id, null as target_debt_id, 0 as priority, ${REVIEWED_OPTIONS} as options from transaction_reviews r join transaction_states s on s.id = r.transaction_id where r.reason = 'bank' and (s.ignored or s.records = 1)${inScope('r.transaction_id')}`,
  ].join(' union all ');
};

export const countingCandidatesView = sqliteView('counting_candidates', optionColumns()).as(
  sql.raw(reviewedOptions('linked_candidates')),
);

export const proposalOptions = sqliteTable(
  'proposal_options',
  {
    candidate_id: integer('candidate_id').notNull(),
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    with_rule_id: integer('with_rule_id'),
    position: integer('position').notNull(),
    key: text('key').notNull(),
    action: text('action', { enum: ruleActions }).notNull(),
    table: text('table', { enum: ruleTables }),
    kind: text('kind').notNull(),
    label: text('label').notNull(),
    level: text('level', { enum: ruleLevels }).notNull(),
    target_id: integer('target_id'),
    target_debt_id: integer('target_debt_id'),
    priority: integer('priority').notNull(),
    options: integer('options').notNull(),
  },
  (t) => [index('proposal_options_transaction').on(t.transaction_id), index('proposal_options_rule').on(t.rule_id)],
);

export const transactionProposalsView = sqliteView('transaction_proposals', {
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  results: integer('results').notNull(),
  fewest: integer('fewest').notNull(),
  sure: integer('sure', { mode: 'boolean' }).notNull(),
  action: text('action', { enum: ruleActions }).notNull(),
  table: text('table', { enum: ruleTables }),
  result: text('result').notNull(),
  label: text('label').notNull(),
  level: text('level', { enum: proposalLevels }).notNull(),
}).as(
  sql`select transaction_id as id, transaction_id, results, fewest, sure, action, "table", result, case when results = 1 then result when results > fewest then 'Several matches' else results || ' options' end as label, case when results > fewest then 'conflict' when results > 1 then 'choice' when sure then 'sure' else 'suggestion' end as level from (select c.transaction_id, count(distinct c.key) as results, min(c.options) as fewest, max(c.options = 1 and c.level = 'sure') as sure, min(c.action) as action, min(c."table") as "table", min(c.label) as result from proposal_options c join transactions t on t.id = c.transaction_id where (t.ignored_at is null and not exists (select 1 from transaction_records tr where tr.transaction_id = c.transaction_id)) or c.transaction_id in (select transaction_id from open_reviews) group by c.transaction_id)`,
);

export const transactionProposalKindsView = sqliteView('transaction_proposal_kinds', {
  id: integer('id').notNull(),
  transaction_id: integer('transaction_id').notNull(),
  kind: text('kind').notNull(),
}).as(
  sql`select min(c.candidate_id) as id, c.transaction_id, c.kind from proposal_options c join transactions t on t.id = c.transaction_id where (t.ignored_at is null and not exists (select 1 from transaction_records tr where tr.transaction_id = c.transaction_id)) or c.transaction_id in (select transaction_id from open_reviews) group by c.transaction_id, c.kind`,
);
