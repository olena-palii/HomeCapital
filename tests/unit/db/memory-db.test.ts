import { describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { memoryDb } from '@db';
import type { DrizzleDB } from '@db';

/** A database on which every migration ran, as the app makes it. */
async function migratedDb(): Promise<DrizzleDB> {
  const actual = await vi.importActual<typeof import('@db')>('@db');
  return actual.memoryDb();
}

type Named = { name: string };

/** Everything of the schema, as SQLite keeps it: tables, indexes, views, and triggers when there are some. */
const schemaOf = (db: DrizzleDB) =>
  db.all<Named & { type: string }>(sql`select type, name, tbl_name, sql from sqlite_master order by type, name`);

/** Columns filled with the time the migrations ran. */
const TIMES = ['created_at', 'updated_at'];

/** The rows of every table but the times they were written; `__drizzle_migrations` keeps its own times. */
function rowsOf(db: DrizzleDB): Record<string, unknown[]> {
  const tables = schemaOf(db).filter(({ type }) => type === 'table');
  return Object.fromEntries(
    tables.map(({ name }) => {
      const rows = db.all<Record<string, unknown>>(sql.raw(`select * from "${name}"`));
      if (name === '__drizzle_migrations') return [name, rows];
      return [name, rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !TIMES.includes(key))))];
    }),
  );
}

/** The settings of the connection and the database: every pragma that gives one value. */
function settingsOf(db: DrizzleDB): Record<string, unknown> {
  // They run work on the database instead of telling a setting.
  const work = ['incremental_vacuum', 'integrity_check', 'optimize', 'quick_check', 'shrink_memory', 'wal_checkpoint'];
  const settings: Record<string, unknown> = {};
  for (const { name } of db.all<Named>(sql`select name from pragma_pragma_list order by name`)) {
    if (work.includes(name)) continue;
    const rows = db.$client.pragma(name) as Record<string, unknown>[];
    if (rows.length === 1 && Object.keys(rows[0]).length === 1) settings[name] = Object.values(rows[0])[0];
  }
  return settings;
}

/** Every function of the connection, the built-in ones and ours. */
const functionsOf = (db: DrizzleDB) =>
  db.all<Named>(sql`select name, builtin, type, enc, narg, flags from pragma_function_list order by 1, 2, 3, 4, 5, 6`);

describe('memoryDb of the unit tests', () => {
  it('has the schema and the rows of a database on which every migration ran', async () => {
    const migrated = await migratedDb();
    const copy = memoryDb();

    expect(schemaOf(copy)).toEqual(schemaOf(migrated));
    expect(rowsOf(copy)).toEqual(rowsOf(migrated));
    expect(rowsOf(copy).countries).toHaveLength(249);
  });

  it('has the settings and the functions of the connection', async () => {
    const migrated = await migratedDb();
    const copy = memoryDb();

    expect(settingsOf(copy)).toEqual(settingsOf(migrated));
    expect(settingsOf(copy)).toMatchObject({ foreign_keys: 1 });
    expect(functionsOf(copy)).toEqual(functionsOf(migrated));
    expect(functionsOf(copy).map(({ name }) => name)).toContain('sort_key');
    const keys = sql`select lower('КАВА Ї') as lower, sort_key('Кава 10') as "key", sort_key(null) as "none"`;
    expect(copy.get(keys)).toEqual(migrated.get(keys));
    expect(copy.get(sql`select lower('КАВА Ї') as lower`)).toEqual({ lower: 'кава ї' });
  });

  it('shares nothing with the other databases, also the ones made after a change', () => {
    const changed = memoryDb();
    const before = memoryDb();
    changed.run(sql`delete from time_zones`);
    changed.run(sql`create table extra (id integer)`);
    const after = memoryDb();

    for (const db of [before, after]) {
      expect(db.get(sql`select count(*) as n from time_zones`)).toEqual({ n: 419 });
      expect(schemaOf(db).map(({ name }) => name)).not.toContain('extra');
    }
  });
});
