import { integer, text } from 'drizzle-orm/sqlite-core';
import { institutions } from './institutions';
import { baseTable } from './base';

export const statementImports = baseTable('statement_imports', {
  file_name: text('file_name').notNull(),
  institution_id: integer('institution_id')
    .notNull()
    .references(() => institutions.id, { onDelete: 'cascade' }),
});
