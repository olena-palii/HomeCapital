import { sql } from 'drizzle-orm';
import { integer, sqliteView, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import {
  commissionTypes,
  origins,
  ruleActions,
  ruleLevels,
  ruleListLevels,
  ruleTables,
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
    priority: integer('priority').notNull().default(0),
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
  label: text('label').notNull(),
  key: text('key').notNull(),
  kind: text('kind').notNull(),
}).as(
  sql`select x.id, x.rule_id, x.position, x.action, x."table", x.category_id, x.income_category_id, x.tax_type, x.tax_base, x.commission_type, case when x.action = 'ignore' then 'Ignore' when x."table" = 'expenses' then 'Expense · ' || coalesce(cat.name, '') when x."table" = 'incomes' then 'Income · ' || coalesce(ic.name, '') when x."table" = 'taxes' then 'Tax · ' || x.tax_type || ', ' || x.tax_base when x."table" = 'commissions' then 'Commission · ' || x.commission_type else 'Dividend' end as label, x.action || '|' || coalesce(x."table", '') || '|' || coalesce(x.category_id, '') || '|' || coalesce(x.income_category_id, '') || '|' || coalesce(x.tax_type, '') || '|' || coalesce(x.tax_base, '') || '|' || coalesce(x.commission_type, '') as key, coalesce(x."table", x.action) as kind from rule_results x left join categories cat on cat.id = x.category_id left join income_categories ic on ic.id = x.income_category_id`,
);

/** A condition of a rule as it is stored and read: the field, the operator, and the values. */
export type StoredRuleCondition = { field: RuleField; operator: RuleOperator; values: (string | number)[] };

/** A result of a rule as it is read: its values, its label, and its key. */
export type StoredRuleResult = {
  action: (typeof ruleActions)[number];
  table: (typeof ruleTables)[number] | null;
  category_id: number | null;
  income_category_id: number | null;
  tax_type: (typeof taxTypes)[number] | null;
  tax_base: (typeof taxBases)[number] | null;
  commission_type: (typeof commissionTypes)[number] | null;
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
  /** Its own level, or `choice` for a rule of several results. */
  level: text('level', { enum: ruleListLevels }).notNull(),
  priority: integer('priority').notNull(),
  conditions: text('conditions', { mode: 'json' }).$type<StoredRuleCondition[]>().notNull(),
  results: text('results', { mode: 'json' }).$type<StoredRuleResult[]>().notNull(),
  /** The label of its one result, or `3 options` for several. */
  result: text('result').notNull(),
  condition_values: text('condition_values'),
});

/**
 * Rules with their conditions and their results in their order, the result as the pages name it
 * (`Expense · Groceries`, `3 options`), and the values of the conditions as text for the search, an institution and
 * an account by name. What reads every rule to work out candidates reads this view, which counts nothing.
 */
export const rulesWithConditionsView = sqliteView('rules_with_conditions', ruleColumns()).as(
  sql`select r.id, r.created_at, r.updated_at, r.origin, r.name, r.enabled, case when (select count(*) from rule_results where rule_id = r.id) > 1 then 'choice' else r.level end as level, r.priority, (select json_group_array(json_object('field', c.field, 'operator', c.operator, 'values', json(c."values"))) from (select * from rule_conditions where rule_id = r.id order by position) c) as conditions, (select json_group_array(json_object('action', l.action, 'table', l."table", 'category_id', l.category_id, 'income_category_id', l.income_category_id, 'tax_type', l.tax_type, 'tax_base', l.tax_base, 'commission_type', l.commission_type, 'label', l.label, 'key', l.key)) from (select * from rule_result_labels where rule_id = r.id order by position) l) as results, (select case when count(*) > 1 then count(*) || ' options' else min(label) end from rule_result_labels where rule_id = r.id) as result, (select group_concat(case when c.field = 'institution' then coalesce(i.name, '') when c.field = 'account' then coalesce(a.name, '') else v.value end, ' ') from rule_conditions c join json_each(c."values") v left join institutions i on c.field = 'institution' and i.id = v.value left join accounts a on c.field = 'account' and a.id = v.value where c.rule_id = r.id) as condition_values from rules r`,
);

/**
 * The rules of `rules_with_conditions` with how many transactions with a proposal each counts for (`pending`) and
 * how many of them are a Conflict (`conflicts`), counted once for every rule; a disabled rule, and a rule always
 * covered by a rule of a higher priority, has none.
 */
export const rulesView = sqliteView('rules_list', {
  ...ruleColumns(),
  pending: integer('pending').notNull(),
  conflicts: integer('conflicts').notNull(),
}).as(
  sql`select r.*, case when r.enabled then coalesce(k.pending, 0) else 0 end as pending, case when r.enabled then coalesce(k.conflicts, 0) else 0 end as conflicts from rules_with_conditions r left join (select pc.rule_id, count(*) as pending, sum(p.results > p.fewest) as conflicts from counting_candidates pc join transaction_proposals p on p.transaction_id = pc.transaction_id group by pc.rule_id) k on k.rule_id = r.id`,
);
