import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { log } from '@logger';
import { countApplied, moveToSnapshots } from './snapshots';
import type { DatabasePaths } from './snapshots';

export type MigrationSucceeded = {
  success: true;
  newDatabaseCreated: boolean;
  databaseMigrationApplied: boolean;
};

export type MigrationFailed = { success: false; message: string };

export type MigrationResult = MigrationSucceeded | MigrationFailed;

const toErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export function migrationFailed(err: unknown): string {
  const sqlErrorDrizzleKeepsAsCause: unknown = err instanceof Error && 'cause' in err ? err.cause : undefined;
  const sqlError = sqlErrorDrizzleKeepsAsCause instanceof Error ? sqlErrorDrizzleKeepsAsCause : err;
  return `A migration failed: ${toErrorMessage(sqlError)}.`;
}

type RecordedByDrizzleAsCreatedAt = number;

type JournalEntry = { when: RecordedByDrizzleAsCreatedAt; tag: string };

function readJournal(migrationsFolder: string): JournalEntry[] {
  const journal = JSON.parse(fs.readFileSync(path.join(migrationsFolder, 'meta/_journal.json'), 'utf-8')) as {
    entries: JournalEntry[];
  };
  return journal.entries;
}

function hasTable(sqlite: Database.Database, name: string): boolean {
  return sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;
}

function recordedMigrationsInAppliedOrder(sqlite: Database.Database): RecordedByDrizzleAsCreatedAt[] {
  if (!hasTable(sqlite, '__drizzle_migrations')) return [];
  const rows = sqlite.prepare('SELECT created_at FROM __drizzle_migrations ORDER BY rowid').all() as {
    created_at: number;
  }[];
  return rows.map((r) => Number(r.created_at));
}

const pad = (n: number) => String(n).padStart(2, '0');

function tagOrDateOfMigration(sqlite: Database.Database, createdAt: RecordedByDrizzleAsCreatedAt): string {
  if (hasTable(sqlite, '__app_migrations')) {
    const row = sqlite.prepare('SELECT tag FROM __app_migrations WHERE created_at = ?').get(createdAt) as
      { tag: string } | undefined;
    if (row) return row.tag;
  }
  const d = new Date(createdAt);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function firstRecordedMigrationNotAtItsPlaceInFolder(
  sqlite: Database.Database,
  journal: JournalEntry[],
): string | null {
  const recorded = recordedMigrationsInAppliedOrder(sqlite);
  const firstOutOfPlace = recorded.findIndex((createdAt, i) => journal[i]?.when !== createdAt);
  return firstOutOfPlace === -1 ? null : tagOrDateOfMigration(sqlite, recorded[firstOutOfPlace]);
}

function readWithoutChanging<T>(file: string, read: (sqlite: Database.Database) => T): T {
  const sqlite = new Database(file, { readonly: true, fileMustExist: true });
  try {
    return read(sqlite);
  } finally {
    sqlite.close();
  }
}

function recordMissingNamesOfRecordedMigrations(file: string, journal: JournalEntry[]): number {
  const sqlite = new Database(file);
  try {
    sqlite.exec('CREATE TABLE IF NOT EXISTS __app_migrations (created_at integer PRIMARY KEY, tag text NOT NULL)');
    const recorded = new Set(recordedMigrationsInAppliedOrder(sqlite));
    const insert = sqlite.prepare('INSERT OR IGNORE INTO __app_migrations (created_at, tag) VALUES (?, ?)');
    return sqlite.transaction(() =>
      journal.filter((entry) => recorded.has(entry.when)).reduce((n, e) => n + insert.run(e.when, e.tag).changes, 0),
    )();
  } finally {
    sqlite.close();
  }
}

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

export function inspectDatabase(
  file: string,
  migrationsFolder: string,
): { migrated: boolean; unknown: string | null; current: boolean } {
  const journal = readJournal(migrationsFolder);
  return readWithoutChanging(file, (sqlite) => {
    const recorded = recordedMigrationsInAppliedOrder(sqlite);
    const firstUnknown = firstRecordedMigrationNotAtItsPlaceInFolder(sqlite, journal);
    const named = hasTable(sqlite, '__app_migrations')
      ? (sqlite.prepare('SELECT COUNT(*) AS n FROM __app_migrations').get() as { n: number }).n
      : 0;
    const hasEveryMigrationOfFolderEachNamed =
      firstUnknown === null && recorded.length === journal.length && named >= recorded.length;
    return {
      migrated: hasTable(sqlite, '__drizzle_migrations'),
      unknown: firstUnknown,
      current: hasEveryMigrationOfFolderEachNamed,
    };
  });
}

export function migrateCopy(file: string, migrationsFolder: string): void {
  migrateFile(file, migrationsFolder);
  recordMissingNamesOfRecordedMigrations(file, readJournal(migrationsFolder));
}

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
    const nothingToApplyOrNameSoNoCopy = inspected.current;
    if (nothingToApplyOrNameSoNoCopy) {
      log.info('No new migrations');
      return { success: true, newDatabaseCreated: false, databaseMigrationApplied: false };
    }
  }
  const copy = `${dbPath}.migrating`;
  fs.rmSync(copy, { force: true });
  if (existed) fs.copyFileSync(dbPath, copy);
  let counts: { before: number; after: number };
  let namesAdded: number;
  try {
    counts = migrateFile(copy, migrationsFolder);
    namesAdded = recordMissingNamesOfRecordedMigrations(copy, journal);
  } catch (err) {
    fs.rmSync(copy, { force: true });
    return { success: false, message: migrationFailed(err) };
  }
  const applied = counts.after > counts.before;
  if (existed && applied) moveToSnapshots(paths);
  const onlyNamesAddedSoNoSnapshot = !applied && namesAdded > 0;
  if (!existed || applied || onlyNamesAddedSoNoSnapshot) fs.renameSync(copy, dbPath);
  else fs.rmSync(copy, { force: true });
  log.info(applied ? 'Migrations applied' : 'No new migrations');
  return { success: true, newDatabaseCreated: !existed, databaseMigrationApplied: applied };
}
