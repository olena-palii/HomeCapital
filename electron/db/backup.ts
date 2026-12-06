import fs from 'node:fs';
import { inspectDatabase, migrateCopy, migrationFailed } from './migrator';
import { copyDatabase, moveToSnapshots } from './snapshots';
import type { DatabasePaths } from './snapshots';

/**
 * Writes a consistent copy of the database to `destPath`, replacing a file that is there. The copy is made on a
 * connection of its own, so the app may have the database open.
 * @param dbPath - the database file.
 * @param destPath - where the copy goes.
 */
export function createBackup(dbPath: string, destPath: string): void {
  copyDatabase(dbPath, destPath);
}

/** Why a file cannot become the database; `message` is shown to the user as is. */
export type Refused = { ok: false; message: string };

const toErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Whether the migrations recorded in the file are the first migrations of the folder, in the same order.
 * @param file - the backup.
 * @param migrationsFolder - the migrations of the running version.
 * @returns ok, or why the file cannot be restored.
 */
export function checkBackup(file: string, migrationsFolder: string): { ok: true } | Refused {
  let inspected: { migrated: boolean; unknown: string | null };
  try {
    inspected = inspectDatabase(file, migrationsFolder);
  } catch (err) {
    return { ok: false, message: `This file cannot be read: ${toErrorMessage(err)}.` };
  }
  if (!inspected.migrated) return { ok: false, message: 'This file is not a Grand Capital database.' };
  if (inspected.unknown !== null) {
    return {
      ok: false,
      message: `This backup was made with a migration this version does not have: ${inspected.unknown}. Restore a backup made before it.`,
    };
  }
  return { ok: true };
}

/**
 * Puts a backup in place of the database: checks it, copies it, applies the missing migrations to the copy, keeps
 * the current database as a snapshot, and swaps the copy in. Until the swap nothing is changed, so a refused backup
 * or a failed migration leaves the database as it was.
 * @param file - the backup; never changed.
 * @param paths - the database, the migrations of the running version, and the snapshots folder.
 * @param beforeSwap - closes an open connection to the database; called once, right before the swap.
 * @returns ok, or why the backup was refused. Throws when the swap itself fails: the database is then back in its
 *   place, and a connection `beforeSwap` closed must be opened again.
 */
export function restoreBackup(file: string, paths: DatabasePaths, beforeSwap?: () => void): { ok: true } | Refused {
  const checked = checkBackup(file, paths.migrationsFolder);
  if (!checked.ok) return checked;
  const copy = `${paths.dbPath}.restoring`;
  fs.rmSync(copy, { force: true });
  try {
    fs.copyFileSync(file, copy);
  } catch (err) {
    fs.rmSync(copy, { force: true });
    throw err;
  }
  try {
    migrateCopy(copy, paths.migrationsFolder);
  } catch (err) {
    fs.rmSync(copy, { force: true });
    return { ok: false, message: migrationFailed(err) };
  }
  beforeSwap?.();
  let moved: string | null = null;
  try {
    if (fs.existsSync(paths.dbPath)) moved = moveToSnapshots(paths);
    fs.renameSync(copy, paths.dbPath);
  } catch (err) {
    // The database goes back to its place, so the app opens it again as it was.
    if (moved !== null && !fs.existsSync(paths.dbPath)) fs.renameSync(moved, paths.dbPath);
    fs.rmSync(copy, { force: true });
    throw err;
  }
  return { ok: true };
}
