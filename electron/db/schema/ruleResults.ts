import { integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categories } from './categories';
import { incomeCategories } from './incomeCategories';
import {
  commissionTypes,
  debtDirections,
  ruleActions,
  ruleTables,
  ruleTransferTypes,
  taxBases,
  taxTypes,
} from './enums';
import { rules } from './rules';

/**
 * A result of a rule, at its place in the rule: an action, and with `create` a table and the values of that table
 * only. A rule of several results offers them to choose from, in their order.
 */
export const ruleResults = baseTable(
  'rule_results',
  {
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    action: text('action', { enum: ruleActions }).notNull(),
    table: text('table', { enum: ruleTables }),
    category_id: integer('category_id').references(() => categories.id),
    income_category_id: integer('income_category_id').references(() => incomeCategories.id),
    tax_type: text('tax_type', { enum: taxTypes }),
    tax_base: text('tax_base', { enum: taxBases }),
    commission_type: text('commission_type', { enum: commissionTypes }),
    /** Set only with the table `transfers`. */
    transfer_type: text('transfer_type', { enum: ruleTransferTypes }),
    /** Set only with the table `debts`: the direction of the debt it opens. */
    debt_direction: text('debt_direction', { enum: debtDirections }),
    /** Of the table `debts`: the Deadline is the date of the transaction plus these days; none without one. */
    debt_deadline_days: integer('debt_deadline_days'),
  },
  (t) => [unique('rule_results_position').on(t.rule_id, t.position)],
);
