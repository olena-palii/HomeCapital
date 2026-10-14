import { eq, getTableColumns } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import { index, integer, real, sqliteTable, sqliteView, text, unique } from 'drizzle-orm/sqlite-core';
import type { SQLiteColumnBuilderBase, SQLiteColumn, SQLiteTableExtraConfigValue } from 'drizzle-orm/sqlite-core';
import { baseTable } from './base';
import type { BaseTable } from './base';
import { currencies } from './currencies';

/** Columns every convertible table has: what was spent, in which currency, on which day. */
const convertibleColumnBuilders = () => ({
  date: text('date').notNull(),
  original_amount: real('original_amount').notNull(),
  original_currency: text('original_currency')
    .notNull()
    .references(() => currencies.code),
});

/** Convertible table: a table with `date`, `original_amount`, and `original_currency` columns. */
export function convertibleTable<T extends Record<string, SQLiteColumnBuilderBase>>(
  name: string,
  extra: T,
  extraConfig?: (self: Record<string, SQLiteColumn>) => SQLiteTableExtraConfigValue[],
) {
  return baseTable(name, { ...convertibleColumnBuilders(), ...extra }, extraConfig);
}

export type ConvertibleTable = BaseTable & {
  date: AnyColumn;
  original_amount: AnyColumn;
  original_currency: AnyColumn;
};

/** Converted table: converted amounts from a convertible table source.
 * `source_id` references the source row in the convertible table.
 * `date`, `original_amount`, `original_currency` are copies from the source row.
 * `currency` is the target currency.
 * `amount` is the converted amount.
 * `exact` is true if the conversion used the exact rate, false if the nearest-date rate was used.
 */
export function convertedTable<S extends ConvertibleTable>(source: S, name: string) {
  return sqliteTable(
    name,
    {
      id: integer('id').primaryKey({ autoIncrement: true }),
      source_id: integer('source_id')
        .notNull()
        .references(() => source.id as SQLiteColumn, { onDelete: 'cascade' }),
      ...convertibleColumnBuilders(),
      currency: text('currency')
        .notNull()
        .references(() => currencies.code),
      amount: real('amount'),
      exact: integer('exact', { mode: 'boolean' }),
    },
    (t) => [
      unique(`${name}_source_currency`).on(t.source_id, t.currency),
      index(`${name}_currency_pair_date`).on(t.currency, t.original_currency, t.date),
    ],
  );
}

export type ConvertedTable = ReturnType<typeof convertedTable>;

/** Converted view: a view combining a convertible table and its converted amounts. */
export function convertedView<S extends ConvertibleTable, C extends ConvertedTable>(
  source: S,
  converted: C,
  name: string,
) {
  return sqliteView(name).as((qb) =>
    qb
      .select({
        ...getTableColumns<S>(source),
        currency: converted.currency,
        amount: converted.amount,
        exact: converted.exact,
      })
      .from(source)
      .innerJoin(converted, eq(converted.source_id, source.id)),
  );
}
