import { log } from '@logger';
import { checkBackup, restoreBackup } from './backup';
import { runMigrations } from './migrator';
import { listSnapshots } from './snapshots';
import type { DatabasePaths, Snapshot } from './snapshots';

export type LaunchProblem = {
  reason: string;
  lastSnapshot: Snapshot | null;
  refused?: string;
};

export type LaunchChoice = { kind: 'last' } | { kind: 'file'; path: string } | { kind: 'quit' };

export type LaunchResult = { ready: true; newDatabaseCreated: boolean } | { ready: false };

export async function launchDatabase(
  paths: DatabasePaths,
  askUser: (problem: LaunchProblem) => Promise<LaunchChoice>,
): Promise<LaunchResult> {
  const migrated = runMigrations(paths);
  if (migrated.success) return { ready: true, newDatabaseCreated: migrated.newDatabaseCreated };
  const newestRestorableSnapshot =
    listSnapshots(paths.snapshotsFolder).find((s) => checkBackup(s.path, paths.migrationsFolder).ok) ?? null;
  let refusedInPreviousRound: string | undefined;
  for (;;) {
    const choice = await askUser({
      reason: migrated.message,
      lastSnapshot: newestRestorableSnapshot,
      ...(refusedInPreviousRound === undefined ? {} : { refused: refusedInPreviousRound }),
    });
    if (choice.kind === 'quit') return { ready: false };
    const file = choice.kind === 'last' ? newestRestorableSnapshot?.path : choice.path;
    if (file === undefined) continue;
    const restored = restoreBackup(file, paths);
    if (restored.ok) {
      log.info(`Database restored from ${file}`);
      return { ready: true, newDatabaseCreated: false };
    }
    refusedInPreviousRound = restored.message;
  }
}
