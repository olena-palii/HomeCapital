import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { launchDatabase, listSnapshots, runMigrations } from '@db';
import type { LaunchChoice, LaunchProblem } from '@db';
import { ADD_COLUMN, BAD, INIT, insertItems, itemIds, tempFolder } from './files';

const temp = tempFolder();

/** An `ask` that records its problems and answers from the list, in order; Quit once the list is used up. */
function answers(...choices: LaunchChoice[]) {
  const problems: LaunchProblem[] = [];
  const ask = (problem: LaunchProblem) => {
    problems.push(problem);
    return Promise.resolve(choices.shift() ?? { kind: 'quit' as const });
  };
  return { problems, ask };
}

describe('launchDatabase', () => {
  it('is ready without asking when the database is current, new, or behind', async () => {
    const v1 = temp.at(temp.migrationsFolder('v1', [INIT]));
    const v2 = temp.at(temp.migrationsFolder('v2', [INIT, ADD_COLUMN]));
    const { problems, ask } = answers();

    expect(await launchDatabase(v1, ask)).toEqual({ ready: true, newDatabaseCreated: true });
    expect(await launchDatabase(v1, ask)).toEqual({ ready: true, newDatabaseCreated: false });
    expect(await launchDatabase(v2, ask)).toEqual({ ready: true, newDatabaseCreated: false });
    expect(problems).toEqual([]);
  });

  it('asks with the reason and the newest fitting snapshot when the database has an unknown migration', async () => {
    const { v1, newest } = openedByNewerVersion();
    const { problems, ask } = answers();

    await launchDatabase(v1, ask);

    expect(problems).toEqual([
      { reason: 'It has a migration this version does not have: 0001_add_column.', lastSnapshot: newest },
    ]);
  });

  it('the last snapshot is null when none passes the check', async () => {
    const v2 = temp.at(temp.migrationsFolder('v2', [INIT, ADD_COLUMN]));
    runMigrations(v2);
    const v0 = temp.at(temp.migrationsFolder('v0', []));
    const { problems, ask } = answers();

    await launchDatabase(v0, ask);

    expect(problems).toMatchObject([{ lastSnapshot: null }]);
  });

  it('Restore Last restores that snapshot, is ready, and keeps the database of before as a snapshot', async () => {
    const { v1 } = openedByNewerVersion();
    const { ask } = answers({ kind: 'last' });

    expect(await launchDatabase(v1, ask)).toEqual({ ready: true, newDatabaseCreated: false });

    expect(itemIds(v1.dbPath)).toEqual([1]);
    expect(runMigrations(v1)).toMatchObject({ success: true });
    const kept = temp.snapshots().map((f) => itemIds(path.join(temp.snapshotsFolder(), f)));
    expect(kept).toContainEqual([1, 2]);
  });

  it('a chosen file that passes is restored and the launch is ready', async () => {
    const { v1 } = openedByNewerVersion();
    const file = path.join(temp.dir, 'backup.db');
    fs.copyFileSync(listSnapshots(temp.snapshotsFolder())[0].path, file);
    const { ask } = answers({ kind: 'file', path: file });

    expect(await launchDatabase(v1, ask)).toEqual({ ready: true, newDatabaseCreated: false });
    expect(itemIds(v1.dbPath)).toEqual([1]);
  });

  it('a refused file asks again with the refusal and the same reason', async () => {
    const { v1, newest } = openedByNewerVersion();
    const file = path.join(temp.dir, 'notes.txt');
    fs.writeFileSync(file, 'plain text that is long enough to be read as the header of a database file');
    const { problems, ask } = answers({ kind: 'file', path: file });

    expect(await launchDatabase(v1, ask)).toEqual({ ready: false });

    const reason = 'It has a migration this version does not have: 0001_add_column.';
    expect(problems).toEqual([
      { reason, lastSnapshot: newest },
      { reason, lastSnapshot: newest, refused: 'This file cannot be read: file is not a database.' },
    ]);
  });

  it('Quit is not ready and leaves every file as it was', async () => {
    const { v1 } = openedByNewerVersion();
    const files = () =>
      fs
        .readdirSync(temp.dir, { recursive: true })
        .map(String)
        .sort()
        .map((f) => [f, fs.statSync(path.join(temp.dir, f)).isFile() ? fs.readFileSync(path.join(temp.dir, f)) : null]);
    const before = files();
    const { ask } = answers({ kind: 'quit' });

    expect(await launchDatabase(v1, ask)).toEqual({ ready: false });
    expect(files()).toEqual(before);
  });

  it('asks with the SQL error when a migration fails', async () => {
    runMigrations(temp.at(temp.migrationsFolder('v1', [INIT])));
    const bad = temp.at(temp.migrationsFolder('bad', [INIT, BAD]));
    const { problems, ask } = answers();

    await launchDatabase(bad, ask);

    expect(problems).toMatchObject([{ reason: 'A migration failed: near "THIS": syntax error.' }]);
  });
});

/**
 * A database a newer version migrated: v1 made it with the item 1, v2 kept it as a snapshot before its migration,
 * and the item 2 was added after.
 */
function openedByNewerVersion() {
  const v1 = temp.at(temp.migrationsFolder('v1', [INIT]));
  runMigrations(v1);
  insertItems(v1.dbPath, 1);
  runMigrations(temp.at(temp.migrationsFolder('v2', [INIT, ADD_COLUMN])));
  insertItems(v1.dbPath, 2);
  return { v1, newest: listSnapshots(temp.snapshotsFolder())[0] };
}
