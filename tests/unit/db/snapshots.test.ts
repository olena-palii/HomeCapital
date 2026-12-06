import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { listSnapshots, runMigrations, takeSnapshot } from '@db';
import { ADD_COLUMN, INIT, itemIds, tempFolder } from './files';

const temp = tempFolder();

afterEach(() => {
  vi.useRealTimers();
});

/** A database with two recorded migrations; the time is 2026-12-05 14:02. */
function database() {
  const paths = temp.at(temp.migrationsFolder('v2', [INIT, ADD_COLUMN]));
  runMigrations(paths);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 2, 30));
  return paths;
}

describe('takeSnapshot', () => {
  it('names a snapshot by the number of recorded migrations and the time', () => {
    const paths = database();

    const snapshot = takeSnapshot(paths);

    expect(temp.snapshots()).toEqual(['before-0002-2026-12-05-1402.db']);
    expect(snapshot.madeAt).toEqual(new Date(2026, 11, 5, 14, 2));
  });

  it('a second snapshot of the same minute gets its own name', () => {
    const paths = database();

    takeSnapshot(paths);
    vi.setSystemTime(new Date(2026, 11, 5, 14, 2, 50));
    const second = takeSnapshot(paths);

    expect(temp.snapshots().sort()).toEqual(['before-0002-2026-12-05-1402-2.db', 'before-0002-2026-12-05-1402.db']);
    expect(second.path).toBe(path.join(temp.snapshotsFolder(), 'before-0002-2026-12-05-1402-2.db'));
  });

  it('a second snapshot of the same minute with another number of migrations is listed as the newer one', () => {
    const paths = database();
    const first = takeSnapshot(paths);
    fs.renameSync(first.path, path.join(temp.snapshotsFolder(), 'before-0001-2026-12-05-1402.db'));

    const second = takeSnapshot(paths);

    expect(path.basename(second.path)).toBe('before-0002-2026-12-05-1402-2.db');
    expect(listSnapshots(temp.snapshotsFolder())[0].path).toBe(second.path);
  });

  it('keeps the 5 newest snapshots and removes the older ones', () => {
    const paths = database();

    for (let day = 1; day <= 7; day++) {
      vi.setSystemTime(new Date(2026, 11, day, 9, 0));
      takeSnapshot(paths);
    }

    expect(temp.snapshots().sort()).toEqual([3, 4, 5, 6, 7].map((day) => `before-0002-2026-12-0${day}-0900.db`));
  });

  it('a snapshot of a database with an open connection holds every committed row', () => {
    const paths = database();
    const open = new Database(paths.dbPath);
    const insert = open.prepare('INSERT INTO items (id) VALUES (?)');
    open.transaction(() => [1, 2, 3].forEach((id) => insert.run(id)))();

    const snapshot = takeSnapshot(paths);
    open.close();

    expect(itemIds(snapshot.path)).toEqual([1, 2, 3]);
  });
});

describe('listSnapshots', () => {
  it('lists snapshots newest first with the time of their names, and ignores other files of the folder', () => {
    const paths = database();
    takeSnapshot(paths);
    vi.setSystemTime(new Date(2026, 11, 5, 14, 2, 50));
    takeSnapshot(paths);
    vi.setSystemTime(new Date(2026, 11, 6, 8, 15));
    takeSnapshot(paths);
    fs.writeFileSync(path.join(temp.snapshotsFolder(), 'notes.txt'), 'kept');
    fs.writeFileSync(path.join(temp.snapshotsFolder(), 'grand-capital-2026-12-01-0.67.0.db'), 'a backup');

    const listed = listSnapshots(temp.snapshotsFolder());

    expect(listed.map((s) => [path.basename(s.path), s.madeAt])).toEqual([
      ['before-0002-2026-12-06-0815.db', new Date(2026, 11, 6, 8, 15)],
      ['before-0002-2026-12-05-1402-2.db', new Date(2026, 11, 5, 14, 2)],
      ['before-0002-2026-12-05-1402.db', new Date(2026, 11, 5, 14, 2)],
    ]);
  });
});
