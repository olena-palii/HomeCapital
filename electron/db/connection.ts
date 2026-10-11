import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));

export type DrizzleDB = ReturnType<typeof drizzle> & { close: () => void };

/**
 * Opens a database that is already migrated (e.g. by `runMigrations`) and applies the connection settings.
 * @param dbPath - SQLite file path, or `:memory:`.
 * @returns the drizzle-wrapped connection.
 */
export function openDb(dbPath: string): DrizzleDB {
  const sqlite = new Database(dbPath);
  sqlite.pragma('foreign_keys = ON');
  // Override SQLite's built-in lower() which is ASCII-only — needed for case-insensitive search over Unicode (e.g. Cyrillic) text.
  sqlite.function('lower', { deterministic: true }, (s: string | null) =>
    s == null ? null : s.normalize('NFC').toLowerCase(),
  );
  const db = drizzle(sqlite) as DrizzleDB;
  db.close = () => sqlite.close();
  return db;
}

/**
 * Opens a database and applies all migrations from the source tree's migrations folder.
 * @param dbPath - SQLite file path, or `:memory:`.
 * @returns the drizzle-wrapped connection.
 */
function createDb(dbPath: string): DrizzleDB {
  const db = openDb(dbPath);
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}

export const memoryDb = (): DrizzleDB => createDb(':memory:');
