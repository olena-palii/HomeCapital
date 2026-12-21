import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve('electron/db/migrations');

type Journal = { entries: { tag: string }[] };

function migrationsUpTo(tag: string): string {
  const folder = path.join(mkdtempSync(path.join(tmpdir(), 'migrations-')), 'migrations');
  cpSync(MIGRATIONS, folder, { recursive: true });
  const journalPath = path.join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as Journal;
  const last = journal.entries.findIndex((entry) => entry.tag === tag);
  writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, last + 1) }));
  return folder;
}

describe('migration of version sources', () => {
  it('turns versions with source manual into edits and keeps mcp', () => {
    const sqlite = new Database(':memory:');
    const db = drizzle(sqlite);
    migrate(db, { migrationsFolder: migrationsUpTo('0050_versions') });
    const insert = sqlite.prepare(
      "INSERT INTO versions (kind, source, content, items, size, hash) VALUES ('rules', ?, '[]', 0, 2, ?)",
    );
    insert.run('manual', 'a');
    insert.run('mcp', 'b');

    migrate(db, { migrationsFolder: MIGRATIONS });

    expect(sqlite.prepare('SELECT source FROM versions ORDER BY id').all()).toEqual([
      { source: 'edits' },
      { source: 'mcp' },
    ]);
    sqlite.close();
  });
});
