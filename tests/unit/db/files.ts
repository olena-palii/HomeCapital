import { afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { DatabasePaths } from '@db';

const FIRST_JOURNAL_WHEN = 1_700_000_000_000;

export type Step = { tag: string; sql: string; when?: number };

export const INIT: Step = { tag: '0000_init', sql: 'CREATE TABLE items (id INTEGER PRIMARY KEY)' };
export const ADD_COLUMN: Step = { tag: '0001_add_column', sql: 'ALTER TABLE items ADD COLUMN name TEXT' };
export const BAD: Step = { tag: '0002_bad', sql: 'THIS IS NOT SQL' };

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
    at: (migrationsFolder: string): DatabasePaths => ({
      dbPath: temp.dbPath(),
      migrationsFolder,
      snapshotsFolder: temp.snapshotsFolder(),
    }),
    snapshots: () => (fs.existsSync(temp.snapshotsFolder()) ? fs.readdirSync(temp.snapshotsFolder()) : []),
    migrationsFolder: (name: string, steps: Step[]): string => {
      const folder = path.join(dir, name);
      fs.mkdirSync(path.join(folder, 'meta'), { recursive: true });
      const sameWhenInJournalsOfEveryVersion = (s: Step, idx: number) => s.when ?? FIRST_JOURNAL_WHEN + idx;
      const entries = steps.map((s, idx) => ({
        idx,
        version: '6',
        when: sameWhenInJournalsOfEveryVersion(s, idx),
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

export function insertItems(file: string, ...ids: number[]): void {
  const db = new Database(file);
  for (const id of ids) db.prepare('INSERT INTO items (id) VALUES (?)').run(id);
  db.close();
}

export function itemIds(file: string): number[] {
  const db = new Database(file, { readonly: true });
  try {
    return (db.prepare('SELECT id FROM items ORDER BY id').all() as { id: number }[]).map((r) => r.id);
  } finally {
    db.close();
  }
}
