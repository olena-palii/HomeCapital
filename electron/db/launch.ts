import { log } from '@logger';
import { checkBackup, restoreBackup } from './backup';
import { runMigrations } from './migrator';
import { listSnapshots } from './snapshots';
import type { DatabasePaths, Snapshot } from './snapshots';

/** Why the database cannot be used by the running version, and what can be restored in its place. */
export type LaunchProblem = {
  /** One sentence: the migration the version does not have, the SQL error, or that the file cannot be read. */
  reason: string;
  /** The newest snapshot that passes `checkBackup`; null when none does. */
  lastSnapshot: Snapshot | null;
  /** Why the file chosen in the previous round was refused. */
  refused?: string;
};

/** What the user chose for a launch problem: restore the last snapshot, restore a file, or quit. */
export type LaunchChoice = { kind: 'last' } | { kind: 'file'; path: string } | { kind: 'quit' };

/** Whether the database is ready for the services, and whether this launch created it. */
export type LaunchResult = { ready: true; newDatabaseCreated: boolean } | { ready: false };

/**
 * Brings the database to the schema of the running version. On a problem asks what to do and repeats until a
 * restore succeeds or the choice is to quit.
 * @param paths - the database, the migrations of the running version, and the snapshots folder.
 * @param ask - asks the user what to do about a problem.
 * @returns ready with whether the database was created, or not ready when the choice was to quit.
 */
export async function launchDatabase(
  paths: DatabasePaths,
  ask: (problem: LaunchProblem) => Promise<LaunchChoice>,
): Promise<LaunchResult> {
  const migrated = runMigrations(paths);
  if (migrated.success) return { ready: true, newDatabaseCreated: migrated.newDatabaseCreated };
  const lastSnapshot =
    listSnapshots(paths.snapshotsFolder).find((s) => checkBackup(s.path, paths.migrationsFolder).ok) ?? null;
  let refused: string | undefined;
  for (;;) {
    const choice = await ask({ reason: migrated.message, lastSnapshot, ...(refused === undefined ? {} : { refused }) });
    if (choice.kind === 'quit') return { ready: false };
    const file = choice.kind === 'last' ? lastSnapshot?.path : choice.path;
    if (file === undefined) continue;
    const restored = restoreBackup(file, paths);
    if (restored.ok) {
      log.info(`Database restored from ${file}`);
      return { ready: true, newDatabaseCreated: false };
    }
    refused = restored.message;
  }
}
