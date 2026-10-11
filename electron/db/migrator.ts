import fs from 'node:fs';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

export type MigrationResult = { success: boolean; message: string; dbCreated: boolean };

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
 * @returns `{ success: true, message, dbCreated: boolean }` on a clean migration, or
 *   `{ success: false, message, dbCreated: false }` with error message.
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
  if (backupExisted && (!dbExisted || isCorrupt(dbPath))) {
    try {
      restoreBackup(backupPath, dbPath);
    } catch (err) {
      // Keep the backup — it's still the only good copy.
      return {
        success: false,
        message: `Restore from backup failed: ${toErrorMessage(err)}. Backup at ${backupPath}.`,
        dbCreated: false,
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
      return { success: false, message: `Backup failed. Error: ${toErrorMessage(err)}`, dbCreated: false };
    }
  }

  // Try to run the migrations.
  const sqlite = new Database(dbPath);
  let migrateErr: unknown;
  try {
    migrate(drizzle(sqlite), { migrationsFolder });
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
      return { success: false, message: msg, dbCreated: false };
    }
    try {
      restoreBackup(backupPath, dbPath);
    } catch (restoreErr) {
      // Both migration and restore failed. Keep the backup.
      return {
        success: false,
        message: `${msg}. Restore also failed: ${toErrorMessage(restoreErr)}. Backup at ${backupPath}.`,
        dbCreated: false,
      };
    }
    removeQuietly(backupPath);
    return { success: false, message: msg, dbCreated: false };
  }

  removeQuietly(backupPath);
  return { success: true, message: 'Migration succeeded', dbCreated: !dbExisted };
}
