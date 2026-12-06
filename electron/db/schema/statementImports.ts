import { integer, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { baseTable } from './base';

/**
 * One statement file imported into transactions; `created_at` is the time of the import. Its statements are the
 * periods of the accounts it has rows of.
 */
export const statementImports = baseTable('statement_imports', {
  file_name: text('file_name').notNull(),
  institution_id: integer('institution_id')
    .notNull()
    .references(() => institutions.id, { onDelete: 'cascade' }),
});
