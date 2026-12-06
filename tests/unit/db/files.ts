import { afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { DatabasePaths } from '@db';

/** A migration; `when` is the time of its journal entry, 1_700_000_000_000 plus its index by default. */
export type Step = { tag: string; sql: string; when?: number };

export const INIT: Step = { tag: '0000_init', sql: 'CREATE TABLE items (id INTEGER PRIMARY KEY)' };
export const ADD_COLUMN: Step = { tag: '0001_add_column', sql: 'ALTER TABLE items ADD COLUMN name TEXT' };
export const BAD: Step = { tag: '0002_bad', sql: 'THIS IS NOT SQL' };

/** A temp folder per test, removed after it, with the database `data.db` and the folder `snapshots` in it. */
export function tempFolder() {
  let dir = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-db-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const temp = {
    get dir() {
      return dir;
    },
    dbPath: () => path.join(dir, 'data.db'),
    snapshotsFolder: () => path.join(dir, 'snapshots'),
    /** The database of the temp folder with the migrations of `migrationsFolder`. */
    at: (migrationsFolder: string): DatabasePaths => ({
      dbPath: temp.dbPath(),
      migrationsFolder,
      snapshotsFolder: temp.snapshotsFolder(),
    }),
    /** Files of the snapshots folder; none when it does not exist. */
    snapshots: () => (fs.existsSync(temp.snapshotsFolder()) ? fs.readdirSync(temp.snapshotsFolder()) : []),
    /** A migrations folder of the steps, named `name` in the temp folder. */
    migrationsFolder: (name: string, steps: Step[]): string => {
      const folder = path.join(dir, name);
      fs.mkdirSync(path.join(folder, 'meta'), { recursive: true });
      // The same migration has the same `when` in every folder, as in the journals of two versions.
      const entries = steps.map((s, idx) => ({
        idx,
        version: '6',
        when: s.when ?? 1_700_000_000_000 + idx,
        tag: s.tag,
        breakpoints: true,
      }));
      fs.writeFileSync(
        path.join(folder, 'meta/_journal.json'),
        JSON.stringify({ version: '7', dialect: 'sqlite', entries }),
      );
      for (const s of steps) fs.writeFileSync(path.join(folder, `${s.tag}.sql`), s.sql);
      return folder;
    },
  };
  return temp;
}

/**
 * Adds rows to the table `items` of a database file.
 * @param file - the database file.
 * @param ids - the ids of the rows.
 */
export function insertItems(file: string, ...ids: number[]): void {
  const db = new Database(file);
  for (const id of ids) db.prepare('INSERT INTO items (id) VALUES (?)').run(id);
  db.close();
}

/**
 * The ids of the table `items` of a database file.
 * @param file - the database file.
 * @returns the ids, in order.
 */
export function itemIds(file: string): number[] {
  const db = new Database(file, { readonly: true });
  try {
    return (db.prepare('SELECT id FROM items ORDER BY id').all() as { id: number }[]).map((r) => r.id);
  } finally {
    db.close();
  }
}
