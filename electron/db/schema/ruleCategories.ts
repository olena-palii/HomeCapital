import { integer, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { categories } from './categories';
import { rules } from './rules';

/** A category of expenses the built-in rule Vacations applies to: each once per rule. */
export const ruleCategories = baseTable(
  'rule_categories',
  {
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    category_id: integer('category_id')
      .notNull()
      .references(() => categories.id),
  },
  (t) => [unique('rule_categories_category').on(t.rule_id, t.category_id)],
);
