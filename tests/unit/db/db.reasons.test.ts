import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getTableColumns, sql } from 'drizzle-orm';
import { integer, real, text } from 'drizzle-orm/sqlite-core';
import { DrizzleRepository, memoryDb, moveToSnapshots, TransactionOrder } from '@db';
import type { DrizzleDB } from '@db';
import { Query } from '@db/query';
import { baseTable } from '@db/schema/base';
import { tempFolder } from './files';

const temp = tempFolder();

afterEach(() => {
  vi.useRealTimers();
});

const items = baseTable('items', {
  name: text('name').notNull().unique(),
  size: integer('size').notNull(),
  price: real('price'),
});

function itemsRepository() {
  const db = memoryDb();
  db.run(
    sql.raw(
      `create table items (name text not null unique, size integer not null, price real, id integer primary key autoincrement, created_at integer not null default (strftime('%s', 'now')), updated_at integer, origin text not null default 'manual')`,
    ),
  );
  return { db, repository: new DrizzleRepository(db, items) };
}

function countingOrder() {
  const run = vi.fn();
  const order = new TransactionOrder({ run } as unknown as DrizzleDB, (work) => work());
  return { order, refreshes: () => run.mock.calls.length / 2 };
}

describe('db reasons', () => {
  it('a moving inside another one leaves the order to the outermost: the order is worked out once', () => {
    const { order, refreshes } = countingOrder();
    order.moving(() => order.moving(() => order.moving(() => undefined)));
    expect(refreshes()).toBe(1);
  });

  it('a moving whose write throws works nothing out: the database transaction is undone anyway', () => {
    const { order, refreshes } = countingOrder();
    expect(() =>
      order.moving(() => {
        throw new Error('refused');
      }),
    ).toThrow('refused');
    expect(refreshes()).toBe(0);
    order.moving(() => undefined);
    expect(refreshes()).toBe(1);
  });

  it("lower is replaced by one that lowers Cyrillic too: SQLite's own lower is ASCII-only", () => {
    const [row] = memoryDb().all<{ lowered: string }>(sql`select lower('ПРИВІТ Ґанок ABC') as lowered`);
    expect(row.lowered).toBe('привіт ґанок abc');
  });

  it('sort_key orders punctuation first, then numbers by value, then Latin, then Cyrillic, ignoring case', () => {
    const db = memoryDb();
    db.run(sql`create temp table words (word text)`);
    for (const word of ['Яблуко', 'apple', 'item 10', 'item 2', '#tag', 'Banana', 'абрикос', 'item 02'])
      db.run(sql`insert into words values (${word})`);
    const sorted = db.all<{ word: string }>(sql`select word from words order by sort_key(word), word`);
    expect(sorted.map((row) => row.word)).toEqual([
      '#tag',
      'apple',
      'Banana',
      'item 02',
      'item 2',
      'item 10',
      'абрикос',
      'Яблуко',
    ]);
  });

  it('search matches a number as SQLite stores it as text: 100.0 and 1234.5', () => {
    const { db, repository } = itemsRepository();
    repository.insert([
      { name: 'a', size: 1, price: 100 },
      { name: 'b', size: 2, price: 1234.5 },
      { name: 'c', size: 3, price: 7 },
    ]);
    const query = new Query(getTableColumns(items));
    const search = (term: string) =>
      db
        .select()
        .from(items)
        .where(query.whereFromFilter({ search: { columns: ['price'], term } }))
        .all()
        .map((row) => row.name);
    expect(search('100.0')).toEqual(['a']);
    expect(search('1234.5')).toEqual(['b']);
  });

  it('a list of ids longer than SQLite takes in one query is read from one JSON value', () => {
    const { db, repository } = itemsRepository();
    repository.insert([
      { name: 'a', size: 1 },
      { name: 'b', size: 2 },
    ]);
    const query = new Query(getTableColumns(items));
    const ids = Array.from({ length: 40_000 }, (_, i) => i + 1);
    const rows = (where: ReturnType<Query['whereFromFilter']>) => db.select().from(items).where(where).all();
    expect(rows(query.whereFromIds(ids)).map((row) => row.name)).toEqual(['a', 'b']);
    expect(rows(query.whereFromFilter({ excludeIds: ids }))).toEqual([]);
  });

  it('an insert of several chunks is all or nothing: a refused row of a later chunk leaves no row of the first', () => {
    const { repository } = itemsRepository();
    const rows = Array.from({ length: 1200 }, (_, i) => ({ name: `item ${i}`, size: i === 1100 ? null : i }));
    expect(() => repository.insert(rows as { name: string; size: number }[])).toThrow();
    expect(repository.find({})).toEqual([]);
  });

  it('an insert inside a running transaction is a savepoint of it: undone when the running one is', () => {
    const { db, repository } = itemsRepository();
    expect(() =>
      db.transaction(() => {
        repository.insert([{ name: 'a', size: 1 }]);
        throw new Error('undone');
      }),
    ).toThrow('undone');
    expect(repository.find({})).toEqual([]);
  });

  it('an upsert that overwrites stamps updated_at at each write: drizzle would work out $onUpdate once, when prepared', () => {
    const { repository } = itemsRepository();
    repository.insert([{ name: 'a', size: 1 }]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T10:00:00Z'));
    repository.upsert([{ name: 'a', size: 2 }]);
    vi.setSystemTime(new Date('2026-03-02T10:00:00Z'));
    const [overwritten] = repository.upsert([{ name: 'a', size: 3 }]).updated;
    expect(overwritten.updated_at).toBe(Date.parse('2026-03-02T10:00:00Z') / 1000);
  });

  it('a database file that cannot be read is kept as it is, as a snapshot of no recorded migration', () => {
    fs.writeFileSync(temp.dbPath(), 'not a database');
    const paths = { dbPath: temp.dbPath(), migrationsFolder: temp.dir, snapshotsFolder: temp.snapshotsFolder() };
    const snapshot = moveToSnapshots(paths);
    expect(path.basename(snapshot)).toMatch(/^before-0000-/);
    expect(fs.readFileSync(snapshot, 'utf8')).toBe('not a database');
    expect(fs.existsSync(temp.dbPath())).toBe(false);
  });

  it('the db barrel does not export the seed: the seed imports @services, which import @db, so it would be a cycle', () => {
    const barrel = fs.readFileSync(path.join(__dirname, '../../../electron/db/index.ts'), 'utf8');
    expect(barrel).not.toMatch(/seed/);
  });
});
