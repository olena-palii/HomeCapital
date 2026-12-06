import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { log } from '@logger';
import { countApplied, moveToSnapshots } from './snapshots';
import type { DatabasePaths } from './snapshots';

/** `runMigrations` finished: the database is at the schema of the migrations folder. */
export type MigrationSucceeded = {
  success: true;
  /** This run created the database file. */
  newDatabaseCreated: boolean;
  /** This run applied at least one migration. */
  databaseMigrationApplied: boolean;
};

/** `runMigrations` failed: the database file is as it was before the run; `message` says why. */
export type MigrationFailed = { success: false; message: string };

/** Outcome of `runMigrations`; check `success` to narrow it. */
export type MigrationResult = MigrationSucceeded | MigrationFailed;

const toErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Why a migration failed: the SQL error, which Drizzle keeps as the cause of the error it throws.
 * @param err - the caught error.
 * @returns `A migration failed: {error}.`
 */
export function migrationFailed(err: unknown): string {
  const cause: unknown = err instanceof Error && 'cause' in err ? err.cause : undefined;
  return `A migration failed: ${toErrorMessage(cause instanceof Error ? cause : err)}.`;
}

/** An entry of `meta/_journal.json`: Drizzle records `when` as `created_at` of the migration. */
type JournalEntry = { when: number; tag: string };

/**
 * The migrations of a folder, in order.
 * @param migrationsFolder - drizzle-kit migrations with `meta/_journal.json`.
 * @returns the entries of the journal.
 */
function readJournal(migrationsFolder: string): JournalEntry[] {
  const journal = JSON.parse(fs.readFileSync(path.join(migrationsFolder, 'meta/_journal.json'), 'utf-8')) as {
    entries: JournalEntry[];
  };
  return journal.entries;
}

/**
 * Whether a table is in the database.
 * @param sqlite - open connection.
 * @param name - the table.
 * @returns true when it is there.
 */
function hasTable(sqlite: Database.Database, name: string): boolean {
  return sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;
}

/**
 * The `created_at` of each migration Drizzle recorded, in the order they were applied.
 * @param sqlite - open connection.
 * @returns the values; none before the table exists.
 */
function recordedMigrations(sqlite: Database.Database): number[] {
  if (!hasTable(sqlite, '__drizzle_migrations')) return [];
  const rows = sqlite.prepare('SELECT created_at FROM __drizzle_migrations ORDER BY rowid').all() as {
    created_at: number;
  }[];
  return rows.map((r) => Number(r.created_at));
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The name of a recorded migration: its tag in `__app_migrations`, or its date when it has none there.
 * @param sqlite - open connection.
 * @param createdAt - `created_at` of the migration.
 * @returns the name, such as `0031_statement_imports` or `05.12.2026 14:02`.
 */
function migrationName(sqlite: Database.Database, createdAt: number): string {
  if (hasTable(sqlite, '__app_migrations')) {
    const row = sqlite.prepare('SELECT tag FROM __app_migrations WHERE created_at = ?').get(createdAt) as
      { tag: string } | undefined;
    if (row) return row.tag;
  }
  const d = new Date(createdAt);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * The first recorded migration the folder does not have at its place: the recorded migrations must be the first
 * migrations of the folder, in the same order.
 * @param sqlite - open connection.
 * @param journal - the migrations of the folder.
 * @returns the name of that migration, or null when every recorded migration is in its place.
 */
function unknownMigration(sqlite: Database.Database, journal: JournalEntry[]): string | null {
  const recorded = recordedMigrations(sqlite);
  const at = recorded.findIndex((createdAt, i) => journal[i]?.when !== createdAt);
  return at === -1 ? null : migrationName(sqlite, recorded[at]);
}

/**
 * Reads a database file without changing it.
 * @param file - the database file.
 * @param read - reads from the open connection.
 * @returns what `read` returns; throws when the file cannot be opened or read.
 */
function readDatabase<T>(file: string, read: (sqlite: Database.Database) => T): T {
  const sqlite = new Database(file, { readonly: true, fileMustExist: true });
  try {
    return read(sqlite);
  } finally {
    sqlite.close();
  }
}

/**
 * Writes the name of every recorded migration the journal has into `__app_migrations`.
 * @param file - the database file.
 * @param journal - the migrations of the folder.
 * @returns the number of names written that were not there.
 */
function recordNames(file: string, journal: JournalEntry[]): number {
  const sqlite = new Database(file);
  try {
    sqlite.exec('CREATE TABLE IF NOT EXISTS __app_migrations (created_at integer PRIMARY KEY, tag text NOT NULL)');
    const recorded = new Set(recordedMigrations(sqlite));
    const insert = sqlite.prepare('INSERT OR IGNORE INTO __app_migrations (created_at, tag) VALUES (?, ?)');
    return sqlite.transaction(() =>
      journal.filter((entry) => recorded.has(entry.when)).reduce((n, e) => n + insert.run(e.when, e.tag).changes, 0),
    )();
  } finally {
    sqlite.close();
  }
}

/**
 * Applies the migrations of the folder to a database file.
 * @param file - the database file; created when missing.
 * @param migrationsFolder - drizzle-kit migrations with `meta/_journal.json`.
 * @returns the number of migrations recorded before and after.
 */
function migrateFile(file: string, migrationsFolder: string): { before: number; after: number } {
  const sqlite = new Database(file);
  try {
    const before = countApplied(sqlite);
    migrate(drizzle(sqlite), { migrationsFolder });
    return { before, after: countApplied(sqlite) };
  } finally {
    sqlite.close();
  }
}

/**
 * What a database file holds of the migrations of a folder; throws when the file cannot be opened or read.
 * @param file - the database file.
 * @param migrationsFolder - drizzle-kit migrations with `meta/_journal.json`.
 * @returns whether Drizzle recorded migrations in it, the name of the first recorded migration the folder does not
 *   have at its place (null when there is none), and whether it has every migration of the folder, each named.
 */
export function inspectDatabase(
  file: string,
  migrationsFolder: string,
): { migrated: boolean; unknown: string | null; current: boolean } {
  const journal = readJournal(migrationsFolder);
  return readDatabase(file, (sqlite) => {
    const recorded = recordedMigrations(sqlite);
    const unknown = unknownMigration(sqlite, journal);
    const named = hasTable(sqlite, '__app_migrations')
      ? (sqlite.prepare('SELECT COUNT(*) AS n FROM __app_migrations').get() as { n: number }).n
      : 0;
    return {
      migrated: hasTable(sqlite, '__drizzle_migrations'),
      unknown,
      current: unknown === null && recorded.length === journal.length && named >= recorded.length,
    };
  });
}

/**
 * Applies the pending migrations of the folder to a copy of a database and names them; throws when one fails.
 * @param file - the copy, changed in place.
 * @param migrationsFolder - drizzle-kit migrations with `meta/_journal.json`.
 */
export function migrateCopy(file: string, migrationsFolder: string): void {
  migrateFile(file, migrationsFolder);
  recordNames(file, readJournal(migrationsFolder));
}

/**
 * Brings the database to the schema of the migrations folder. The migrations run on a copy, which takes the place
 * of the database only when every migration succeeded, so a failure leaves the database file as it was.
 * @param paths - the database and the migrations folder.
 * @returns whether the database was created and whether a migration was applied, or why it failed.
 */
export function runMigrations(paths: DatabasePaths): MigrationResult {
  const { dbPath, migrationsFolder } = paths;
  const existed = fs.existsSync(dbPath);
  const journal = readJournal(migrationsFolder);
  if (existed) {
    let inspected: { unknown: string | null; current: boolean };
    try {
      inspected = inspectDatabase(dbPath, migrationsFolder);
    } catch (err) {
      return { success: false, message: `This file cannot be read: ${toErrorMessage(err)}.` };
    }
    if (inspected.unknown !== null) {
      return { success: false, message: `It has a migration this version does not have: ${inspected.unknown}.` };
    }
    // Nothing to apply or to name: the database stays as it is, without a copy.
    if (inspected.current) {
      log.info('No new migrations');
      return { success: true, newDatabaseCreated: false, databaseMigrationApplied: false };
    }
  }
  const copy = `${dbPath}.migrating`;
  fs.rmSync(copy, { force: true });
  if (existed) fs.copyFileSync(dbPath, copy);
  let counts: { before: number; after: number };
  let named: number;
  try {
    counts = migrateFile(copy, migrationsFolder);
    named = recordNames(copy, journal);
  } catch (err) {
    fs.rmSync(copy, { force: true });
    return { success: false, message: migrationFailed(err) };
  }
  const applied = counts.after > counts.before;
  if (existed && applied) moveToSnapshots(paths);
  // Only names were added: the copy takes the place of the database without a snapshot.
  if (!existed || applied || named > 0) fs.renameSync(copy, dbPath);
  else fs.rmSync(copy, { force: true });
  log.info(applied ? 'Migrations applied' : 'No new migrations');
  return { success: true, newDatabaseCreated: !existed, databaseMigrationApplied: applied };
}
