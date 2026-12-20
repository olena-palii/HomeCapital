import { sql } from 'drizzle-orm';
import { check, integer, text, unique } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import { rules } from './rules';

export const rulePeriods = baseTable(
  'rule_periods',
  {
    rule_id: integer('rule_id')
      .notNull()
      .references(() => rules.id, { onDelete: 'cascade' }),
    date_from: text('date_from').notNull(),
    date_to: text('date_to').notNull(),
  },
  (t) => [
    unique('rule_periods_from').on(t.rule_id, t.date_from),
    check('rule_periods_order', sql`${t.date_to} >= ${t.date_from}`),
  ],
);
