import { sql } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type {
  SQLiteColumn,
  SQLiteColumnBuilderBase,
  SQLiteTable,
  SQLiteTableExtraConfigValue,
} from 'drizzle-orm/sqlite-core';
import { origins } from './enums';

/** System-managed columns every table gets. */
const baseColumnBuilders = () => ({
  id: integer('id').primaryKey({ autoIncrement: true }),
  created_at: integer('created_at')
    .notNull()
    .default(sql`(strftime('%s', 'now'))`),
  updated_at: integer('updated_at').$onUpdate(() => Math.floor(Date.now() / 1000)),
  origin: text('origin', { enum: origins }).notNull().default('manual'),
});

/** Names of the `baseTable` system columns. */
export const baseColumns = Object.keys(baseColumnBuilders()) as (keyof ReturnType<typeof baseColumnBuilders>)[];

export function baseTable<T extends Record<string, SQLiteColumnBuilderBase>>(
  name: string,
  extra: T,
  extraConfig?: (self: Record<string, SQLiteColumn>) => SQLiteTableExtraConfigValue[],
) {
  return sqliteTable(name, { ...baseColumnBuilders(), ...extra }, extraConfig);
}

export type BaseTable = SQLiteTable & {
  id: AnyColumn;
  created_at: AnyColumn;
  updated_at: AnyColumn;
  origin: AnyColumn;
};
