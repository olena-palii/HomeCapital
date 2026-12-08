import { integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { ruleFields, ruleOperators } from './enums';
import { rules } from './rules';

/**
 * A condition of a rule, at its place in the rule. Its values are a JSON list; an institution and an account are
 * kept by their id, and one deleted later stays in the list.
 */
export const ruleConditions = baseTable(
  'rule_conditions',
  {
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    field: text('field', { enum: ruleFields }).notNull(),
    operator: text('operator', { enum: ruleOperators }).notNull(),
    values: text('values', { mode: 'json' }).$type<(string | number)[]>().notNull(),
  },
  (t) => [unique('rule_conditions_position').on(t.rule_id, t.position)],
);
