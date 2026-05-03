import { sql } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import { integer, sqliteTable } from 'drizzle-orm/sqlite-core';
import type { SQLiteColumnBuilderBase, SQLiteTable } from 'drizzle-orm/sqlite-core';

export function baseTable<T extends Record<string, SQLiteColumnBuilderBase>>(name: string, extra: T) {
  return sqliteTable(name, {
    id: integer('id').primaryKey({ autoIncrement: true }),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(strftime('%s', 'now'))`),
    ...extra,
  });
}

export type BaseTable = SQLiteTable & {
  id: AnyColumn;
  created_at: AnyColumn;
};
