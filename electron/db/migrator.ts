import fs from 'node:fs';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

/** `runMigrations` finished: the DB is at the latest schema. */
export type MigrationSucceeded = {
  success: true;
  message: string;
  /** This launch created the DB file. */
  newDatabaseCreated: boolean;
  /** This launch applied at least one migration. */
  databaseMigrationApplied: boolean;
  /** This launch restored a missing or corrupt DB from a backup before migrating. */
  databaseRestored: boolean;
};

/** `runMigrations` failed: the DB is left as it was before the launch; `message` says why. */
export type MigrationFailed = {
  success: false;
  message: string;
};

/** Outcome of `runMigrations`; check `success` to narrow it. */
export type MigrationResult = MigrationSucceeded | MigrationFailed;

/** Injection for tests. */
export type RunMigrationsOptions = {
  createBackup?: (src: string, dest: string) => void;
  restoreBackup?: (src: string, dest: string) => void;
};

export const defaultCreateBackup = (src: string, dest: string) => {
  if (fs.existsSync(dest)) return;
  fs.copyFileSync(src, dest);
};

const toErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

const removeQuietly = (path: string): void => {
  try {
    fs.rmSync(path, { force: true });
  } catch {
    // Intentionally ignored. User can use the app even if we failed to remove backup.
  }
};

/**
 * Probe a SQLite file for readability. `new Database(path)` opens lazily, so we must
 * run an actual query to force the header/page validation that surfaces corruption.
 */
function isCorrupt(dbPath: string): boolean {
  try {
    const probe = new Database(dbPath);
    try {
      probe.exec('SELECT 1');
    } finally {
      probe.close();
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Counts migrations recorded by Drizzle.
 * @param sqlite - open connection.
 * @returns rows in `__drizzle_migrations`, or 0 before the table exists.
 */
function countApplied(sqlite: Database.Database): number {
  const table = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
    .get();
  if (!table) return 0;
  return (sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get() as { n: number }).n;
}

/**
 * Run all pending Drizzle migrations against the SQLite DB, wrapped in a
 * backup/rollback safety net.
 *
 * On failure, restore the backup.
 * On success, remove the now-stale backup.
 *
 * @param dbPath - Absolute path to the SQLite file.
 * @param migrationsFolder - Directory containing drizzle-kit-generated SQL files and
 *   `meta/_journal.json`. At runtime this lives inside the packaged asar.
 * @param options - Test injection seam for backup/restore filesystem operations.
 *   Production callers should omit this.
 * @returns `{ success: true, message, newDatabaseCreated, databaseMigrationApplied, databaseRestored }` on a clean migration, or
 *   `{ success: false, message }` with error message.
 */
export function runMigrations(
  dbPath: string,
  migrationsFolder: string,
  options: RunMigrationsOptions = {},
): MigrationResult {
  const { createBackup = defaultCreateBackup, restoreBackup = fs.copyFileSync } = options;
  const backupPath = dbPath + '.backup';
  let dbExisted = fs.existsSync(dbPath);
  const backupExisted = fs.existsSync(backupPath);

  // Recovery path: a backup is sitting next to a missing or corrupt DB.
  const databaseRestored = backupExisted && (!dbExisted || isCorrupt(dbPath));
  if (databaseRestored) {
    try {
      restoreBackup(backupPath, dbPath);
    } catch (err) {
      // Keep the backup — it's still the only good copy.
      return {
        success: false,
        message: `Restore from backup failed: ${toErrorMessage(err)}. Backup at ${backupPath}.`,
      };
    }
    removeQuietly(backupPath);
    dbExisted = true;
  }

  // Snapshot the existing DB so we can roll back if migrations fail mid-flight.
  if (dbExisted) {
    try {
      createBackup(dbPath, backupPath);
    } catch (err) {
      return { success: false, message: `Backup failed. Error: ${toErrorMessage(err)}` };
    }
  }

  // Try to run the migrations.
  const sqlite = new Database(dbPath);
  let migrateErr: unknown;
  let databaseMigrationApplied = false;
  try {
    const before = countApplied(sqlite);
    migrate(drizzle(sqlite), { migrationsFolder });
    databaseMigrationApplied = countApplied(sqlite) > before;
  } catch (err) {
    migrateErr = err;
  } finally {
    sqlite.close();
  }

  // Migration failed — attempt to roll back to the pre-migration state.
  if (migrateErr) {
    const msg = toErrorMessage(migrateErr);
    if (!dbExisted) {
      removeQuietly(dbPath);
      return { success: false, message: msg };
    }
    try {
      restoreBackup(backupPath, dbPath);
    } catch (restoreErr) {
      // Both migration and restore failed. Keep the backup.
      return {
        success: false,
        message: `${msg}. Restore also failed: ${toErrorMessage(restoreErr)}. Backup at ${backupPath}.`,
      };
    }
    removeQuietly(backupPath);
    return { success: false, message: msg };
  }

  removeQuietly(backupPath);
  return {
    success: true,
    message: 'Migration succeeded',
    newDatabaseCreated: !dbExisted,
    databaseMigrationApplied,
    databaseRestored,
  };
}
