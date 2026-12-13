import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { integer, text } from 'drizzle-orm/sqlite-core';
import { DrizzleRepository, memoryDb } from '@db';
import { baseTable } from '@db/schema/base';

const switches = baseTable('switches', {
  name: text('name').notNull().unique(),
  on: integer('on', { mode: 'boolean' }),
});
const notes = baseTable('notes', {
  name: text('name').notNull().unique(),
  size: integer('size'),
  data: text('data', { mode: 'json' }).$type<string[]>(),
});

/** Two tables of the test alone: `switches` has a nullable boolean `on`, `notes` a nullable JSON `data`. */
function tables() {
  const db = memoryDb();
  for (const columns of [
    'switches (name text not null unique, "on" integer',
    'notes (name text not null unique, size integer, data text',
  ])
    db.run(
      sql.raw(
        `create table ${columns}, id integer primary key autoincrement, created_at integer not null default (strftime('%s', 'now')), updated_at integer, origin text not null default 'manual')`,
      ),
    );
  /** How SQLite stores the column of each row: `null` for SQL `NULL`, `text` for the text `null`. */
  const typesOf = (table: string, column: string) =>
    db.all<{ type: string }>(sql.raw(`select typeof("${column}") as type from ${table}`)).map(({ type }) => type);
  return { switches: new DrizzleRepository(db, switches), notes: new DrizzleRepository(db, notes), typesOf };
}

/** A prepared statement of drizzle writes the null of a boolean as false, and the null of JSON as the text `null`. */
describe('The prepared writes of DrizzleRepository', () => {
  it('insertNew and replace refuse a table with a nullable boolean or JSON column, and name the table and the column', () => {
    const { switches, notes } = tables();
    const row = { origin: 'manual', created_at: 1 } as const;
    expect(() => switches.insertNew([{ name: 'a', on: true }])).toThrow(/switches\.on: .*a null/);
    expect(() => switches.replace([{ ...row, name: 'a', on: true }])).toThrow(/switches\.on: .*a null/);
    expect(() => notes.insertNew([{ name: 'a' }])).toThrow(/notes\.data: .*a null/);
    expect(() => notes.replace([{ ...row, name: 'a' }])).toThrow(/notes\.data: .*a null/);
  });

  it('upsert refuses to overwrite such a column, and overwrites the others of the table', () => {
    const { switches, notes, typesOf } = tables();
    switches.insert([{ name: 'a', on: true }]);
    notes.insert([{ name: 'a', size: 1, data: null }]);

    expect(() => switches.upsert([{ name: 'a', on: null }])).toThrow(/switches\.on: .*a null/);
    expect(() => notes.upsert([{ name: 'a', data: ['x'] }])).toThrow(/notes\.data: .*a null/);
    expect(switches.export({ selection: {}, sort: [] })).toMatchObject([{ name: 'a', on: true }]);

    const { inserted, updated } = notes.upsert([
      { name: 'a', size: 2 },
      { name: 'b', data: null },
    ]);
    expect([updated, inserted]).toMatchObject([[{ name: 'a', size: 2, data: null }], [{ name: 'b', data: null }]]);
    expect(typesOf('notes', 'data')).toEqual(['null', 'null']);
  });

  it('insert and update store a null of such a column as NULL', () => {
    const { switches, notes, typesOf } = tables();
    switches.insert([
      { name: 'a', on: null },
      { name: 'b', on: true },
    ]);
    notes.insert([
      { name: 'a', data: null },
      { name: 'b', data: ['x'] },
    ]);
    expect([typesOf('switches', 'on'), typesOf('notes', 'data')]).toEqual([
      ['null', 'integer'],
      ['null', 'text'],
    ]);

    switches.update({}, { on: null });
    notes.update({}, { data: null });
    expect([typesOf('switches', 'on'), typesOf('notes', 'data')]).toEqual([
      ['null', 'null'],
      ['null', 'null'],
    ]);
  });
});
