import { sql } from 'drizzle-orm';
import { integer, sqliteView, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import {
  commissionTypes,
  debtDirections,
  origins,
  ruleActions,
  ruleKinds,
  ruleLevels,
  ruleListLevels,
  ruleTables,
  ruleTransferTypes,
  taxBases,
  taxTypes,
} from './enums';
import type { RuleField, RuleOperator } from './enums';

/**
 * A classification rule of the user: a name, its conditions in `rule_conditions`, its results in `rule_results`, and
 * a level. It fits a transaction when every condition does, and then gives it a candidate; it never writes a record
 * itself. The level applies to a rule of one result. Of the rules that fit a transaction, only those with the highest
 * priority count.
 */
export const rules = baseTable(
  'rules',
  {
    name: text('name').notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    level: text('level', { enum: ruleLevels }).notNull().default('suggestion'),
    /** Its Sure matches are approved at the end of an import; only a Sure rule of one result or a built-in rule has it. */
    auto_approve: integer('auto_approve', { mode: 'boolean' }).notNull().default(false),
    priority: integer('priority').notNull().default(0),
    /** `custom` for a rule of the user; set by the app. */
    kind: text('kind', { enum: ruleKinds }).notNull().default('custom'),
    /** The days of an exact match: of `transfer`, `refund`, and `tax`. */
    exact_days: integer('exact_days'),
    /** The days of a close match: of `transfer`, `refund`, `commission`, and `tax`. */
    close_days: integer('close_days'),
    /** How far a close amount may be, in percent: of `transfer` and `commission`. */
    close_percent: integer('close_percent'),
  },
  (t) => [uniqueIndex('rules_name').on(sql`lower(${t.name})`)],
);

/**
 * Every result of every rule: its values, the result as the pages name it (`Expense · Groceries`, `Ignore`), `key`,
 * equal for two results with the same action, table, and values, and `kind`, `ignore` or the table, what the filter
 * Result picks.
 */
export const ruleResultLabelsView = sqliteView('rule_result_labels', {
  id: integer('id').notNull(),
  rule_id: integer('rule_id').notNull(),
  position: integer('position').notNull(),
  action: text('action', { enum: ruleActions }).notNull(),
  table: text('table', { enum: ruleTables }),
  category_id: integer('category_id'),
  income_category_id: integer('income_category_id'),
  tax_type: text('tax_type', { enum: taxTypes }),
  tax_base: text('tax_base', { enum: taxBases }),
  commission_type: text('commission_type', { enum: commissionTypes }),
  transfer_type: text('transfer_type', { enum: ruleTransferTypes }),
  debt_direction: text('debt_direction', { enum: debtDirections }),
  debt_deadline_days: integer('debt_deadline_days'),
  label: text('label').notNull(),
  key: text('key').notNull(),
  kind: text('kind').notNull(),
}).as(
  sql`select x.id, x.rule_id, x.position, x.action, x."table", x.category_id, x.income_category_id, x.tax_type, x.tax_base, x.commission_type, x.transfer_type, x.debt_direction, x.debt_deadline_days, case when x.action = 'ignore' then 'Ignore' when x."table" = 'transfers' then case when x.transfer_type = 'atm' then 'Transfer · ATM' else 'Transfer' end when x."table" = 'expenses' then 'Expense · ' || coalesce(cat.name, '') when x."table" = 'incomes' then 'Income · ' || coalesce(ic.name, '') when x."table" = 'taxes' then 'Tax · ' || x.tax_type || ', ' || x.tax_base when x."table" = 'commissions' then 'Commission · ' || x.commission_type when x."table" = 'investments' then 'Investment' when x."table" = 'crypto_investments' then 'Crypto Investment' when x."table" = 'debts' then case when x.debt_direction = 'lent' then 'Debt · Lent' else 'Debt · Borrowed' end else 'Dividend' end as label, x.action || '|' || coalesce(x."table", '') || '|' || coalesce(x.category_id, '') || '|' || coalesce(x.income_category_id, '') || '|' || coalesce(x.tax_type, '') || '|' || coalesce(x.tax_base, '') || '|' || coalesce(x.commission_type, '') || '|' || coalesce(x.transfer_type, '') || case when x."table" = 'debts' then '|' || coalesce(x.debt_direction, '') || '|' || coalesce(x.debt_deadline_days, '') else '' end as key, coalesce(x."table", x.action) as kind from rule_results x left join categories cat on cat.id = x.category_id left join income_categories ic on ic.id = x.income_category_id`,
);

/** A condition of a rule as it is stored and read: the field, the operator, and the values. */
export type StoredRuleCondition = { field: RuleField; operator: RuleOperator; values: (string | number)[] };

/** A period of the built-in rule Vacations: a first and a last date, `YYYY-MM-DD`, both counted. */
export type RulePeriod = { date_from: string; date_to: string };

/** A result of a rule as it is read: its values, its label, and its key. */
export type StoredRuleResult = {
  action: (typeof ruleActions)[number];
  table: (typeof ruleTables)[number] | null;
  category_id: number | null;
  income_category_id: number | null;
  tax_type: (typeof taxTypes)[number] | null;
  tax_base: (typeof taxBases)[number] | null;
  commission_type: (typeof commissionTypes)[number] | null;
  transfer_type: (typeof ruleTransferTypes)[number] | null;
  debt_direction: (typeof debtDirections)[number] | null;
  debt_deadline_days: number | null;
  label: string;
  key: string;
};

/** The columns of a rule with its conditions, its results, and the values of its conditions as text. */
const ruleColumns = () => ({
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  name: text('name').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull(),
  /** Its own level, `choice` for a rule of several results and for Vacations, or `match` for a built-in rule. */
  level: text('level', { enum: ruleListLevels }).notNull(),
  auto_approve: integer('auto_approve', { mode: 'boolean' }).notNull(),
  priority: integer('priority').notNull(),
  kind: text('kind', { enum: ruleKinds }).notNull(),
  exact_days: integer('exact_days'),
  close_days: integer('close_days'),
  close_percent: integer('close_percent'),
  /** The built-in rules first, in the order of their kinds, then the rules of the user: the default order. */
  kind_order: integer('kind_order').notNull(),
  conditions: text('conditions', { mode: 'json' }).$type<StoredRuleCondition[]>().notNull(),
  results: text('results', { mode: 'json' }).$type<StoredRuleResult[]>().notNull(),
  /**
   * The label of its one result, `3 options` for several, the fixed result of a built-in rule, or the result of
   * Vacations, `No category` without one.
   */
  result: text('result').notNull(),
  condition_values: text('condition_values'),
  /** The categories of expenses Vacations applies to; none for another rule. */
  vacation_category_ids: text('vacation_category_ids', { mode: 'json' }).$type<number[]>().notNull(),
  /** The periods of Vacations, the latest first date first; none for another rule. */
  periods: text('periods', { mode: 'json' }).$type<RulePeriod[]>().notNull(),
});

/**
 * Rules with their conditions and their results in their order, the result as the pages name it
 * (`Expense · Groceries`, `3 options`), and the values of the conditions as text for the search, an institution and
 * an account by name. What reads every rule to work out candidates reads this view, which counts nothing.
 */
export const rulesWithConditionsView = sqliteView('rules_with_conditions', ruleColumns()).as(
  sql`select r.id, r.created_at, r.updated_at, r.origin, r.name, r.enabled, case when r.kind = 'vacation' then 'choice' when r.kind <> 'custom' then 'match' when (select count(*) from rule_results where rule_id = r.id) > 1 then 'choice' else r.level end as level, r.auto_approve, r.priority, r.kind, r.exact_days, r.close_days, r.close_percent, case r.kind when 'transfer' then 1 when 'cash' then 2 when 'refund' then 3 when 'commission' then 4 when 'tax' then 5 when 'vacation' then 6 when 'debt' then 7 else 8 end as kind_order, (select json_group_array(json_object('field', c.field, 'operator', c.operator, 'values', json(c."values"))) from (select * from rule_conditions where rule_id = r.id order by position) c) as conditions, (select json_group_array(json_object('action', l.action, 'table', l."table", 'category_id', l.category_id, 'income_category_id', l.income_category_id, 'tax_type', l.tax_type, 'tax_base', l.tax_base, 'commission_type', l.commission_type, 'transfer_type', l.transfer_type, 'debt_direction', l.debt_direction, 'debt_deadline_days', l.debt_deadline_days, 'label', l.label, 'key', l.key)) from (select * from rule_result_labels where rule_id = r.id order by position) l) as results, case r.kind when 'transfer' then 'Transfer to it' when 'cash' then 'Transfer to it' when 'refund' then 'Refund linked' when 'commission' then 'Commission linked' when 'tax' then 'Tax linked' when 'debt' then 'Repayment linked' when 'vacation' then coalesce((select min(label) from rule_result_labels where rule_id = r.id), 'No category') else (select case when count(*) > 1 then count(*) || ' options' else min(label) end from rule_result_labels where rule_id = r.id) end as result, (select group_concat(case when c.field = 'institution' then coalesce(i.name, '') when c.field = 'account' then coalesce(a.name, '') else v.value end, ' ') from rule_conditions c join json_each(c."values") v left join institutions i on c.field = 'institution' and i.id = v.value left join accounts a on c.field = 'account' and a.id = v.value where c.rule_id = r.id) as condition_values, (select json_group_array(c.category_id) from (select category_id from rule_categories where rule_id = r.id order by category_id) c) as vacation_category_ids, (select json_group_array(json_object('date_from', p.date_from, 'date_to', p.date_to)) from (select date_from, date_to from rule_periods where rule_id = r.id order by date_from desc) p) as periods from rules r`,
);

/**
 * The rules of `rules_with_conditions` with how many transactions with a proposal each counts for (`pending`) and
 * how many of them are a Conflict (`conflicts`), counted by transactions: a transaction with two targets of a rule is
 * one. A built-in rule whose target a rule of the user took counts for the transaction too. A disabled rule, and a
 * rule always covered by a rule of a higher priority, has none.
 */
export const rulesView = sqliteView('rules_list', {
  ...ruleColumns(),
  pending: integer('pending').notNull(),
  conflicts: integer('conflicts').notNull(),
}).as(
  sql`select r.*, case when r.enabled then coalesce(k.pending, 0) else 0 end as pending, case when r.enabled then coalesce(k.conflicts, 0) else 0 end as conflicts from rules_with_conditions r left join (select rule_id, count(*) as pending, sum(conflict) as conflicts from (select distinct o.transaction_id, case w.which when 0 then o.rule_id else o.with_rule_id end as rule_id, o.conflict from (select transaction_id, rule_id, with_rule_id, max(dr) over (partition by transaction_id) > min(options) over (partition by transaction_id) as conflict from (select c.*, dense_rank() over (partition by c.transaction_id order by c.key) as dr from proposal_options c join transactions t on t.id = c.transaction_id where c.key not like 'keep|%' and ((t.ignored_at is null and not exists (select 1 from transaction_records tr where tr.transaction_id = c.transaction_id)) or c.transaction_id in (select transaction_id from open_reviews)))) o join (select 0 as which union all select 1) w where (case w.which when 0 then o.rule_id else o.with_rule_id end) is not null) group by rule_id) k on k.rule_id = r.id`,
);
