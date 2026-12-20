import fs from 'node:fs';
import { inspectDatabase, migrateCopy, migrationFailed } from './migrator';
import { copyDatabase, moveToSnapshots } from './snapshots';
import type { DatabasePaths } from './snapshots';

export function createBackup(dbPath: string, destPath: string): void {
  copyDatabase(dbPath, destPath);
}

type ShownToUserAsIs = string;

export type Refused = { ok: false; message: ShownToUserAsIs };

const toErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export function checkBackup(file: string, migrationsFolder: string): { ok: true } | Refused {
  let inspected: { migrated: boolean; unknown: string | null };
  try {
    inspected = inspectDatabase(file, migrationsFolder);
  } catch (err) {
    return { ok: false, message: `This file cannot be read: ${toErrorMessage(err)}.` };
  }
  if (!inspected.migrated) return { ok: false, message: 'This file is not a Home Capital database.' };
  if (inspected.unknown !== null) {
    return {
      ok: false,
      message: `This backup was made with a migration this version does not have: ${inspected.unknown}. Restore a backup made before it.`,
    };
  }
  return { ok: true };
}

export function restoreBackup(
  file: string,
  paths: DatabasePaths,
  closeConnectionBeforeSwap?: () => void,
): { ok: true } | Refused {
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
  closeConnectionBeforeSwap?.();
  let movedToSnapshots: string | null = null;
  try {
    if (fs.existsSync(paths.dbPath)) movedToSnapshots = moveToSnapshots(paths);
    fs.renameSync(copy, paths.dbPath);
  } catch (err) {
    if (movedToSnapshots !== null && !fs.existsSync(paths.dbPath)) fs.renameSync(movedToSnapshots, paths.dbPath);
    fs.rmSync(copy, { force: true });
    throw err;
  }
  return { ok: true };
}
