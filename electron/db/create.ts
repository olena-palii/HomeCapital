import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));

export type DrizzleDB = ReturnType<typeof drizzle> & { close: () => void };

export function createDb(dbPath: string): DrizzleDB {
  const sqlite = new Database(dbPath);
  sqlite.pragma('foreign_keys = ON');
  // Override SQLite's built-in lower() which is ASCII-only — needed for case-insensitive search over Unicode (e.g. Cyrillic) text.
  sqlite.function('lower', { deterministic: true }, (s: string | null) =>
    s == null ? null : s.normalize('NFC').toLowerCase(),
  );
  const db = drizzle(sqlite) as DrizzleDB;
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  db.close = () => sqlite.close();
  return db;
}

export const memoryDb = (): DrizzleDB => createDb(':memory:');
