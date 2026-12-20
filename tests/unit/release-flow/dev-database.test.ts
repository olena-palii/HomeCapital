import Database from 'better-sqlite3';
import fs from 'node:fs';
import promises from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { syncMain } from '../../../scripts/release-flow/sync';
import { database, DATABASE_FILES, MIGRATIONS, removeWorlds, schema, SLOW, table, World, type Checkout } from './world';

afterAll(removeWorlds);

const MINE = schema({ tables: `${table('mine')}\n\n\n` });
const THEIRS = schema({ columns: 'extra: text(),' });

const contentOf = (checkout: Checkout, folder: string) =>
  checkout.exists(folder)
    ? DATABASE_FILES.map((file) => fs.readFileSync(path.join(checkout.root, folder, file), 'base64'))
    : null;

async function releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber(): Promise<World> {
  const world = await World.create();
  await world.branch.migrate('mine', MINE);
  await world.release('0.84.1');
  await world.land('0.85.0', (other) => other.migrate('theirs', THEIRS));
  return world;
}

function openAppOfTheWorktree(world: World): Database.Database {
  const app = new Database(path.join(world.branch.root, '.dev-data/data.db'));
  app.prepare('SELECT name FROM notes').all();
  return app;
}

describe('the database of a worktree', SLOW, () => {
  test('scenario 18: one that ran our old migration is moved aside with everything in it', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    database(world.branch);
    world.branch.write('.dev-data/snapshots/kept.db', 'kept');
    const before = contentOf(world.branch, '.dev-data');

    await syncMain(world.context());

    expect(contentOf(world.branch, '.dev-data/before-0002')).toEqual(before);
    expect(DATABASE_FILES.filter((file) => world.branch.exists(`.dev-data/${file}`))).toEqual([]);
    expect(world.branch.read('.dev-data/snapshots/kept.db')).toBe('kept');
    expect(world.output.join('\n')).toContain('.dev-data/before-0002');
    const moved = new Database(path.join(world.branch.root, '.dev-data/before-0002/data.db'));
    expect(moved.prepare('SELECT name FROM notes').all()).toEqual([{ name: 'imported' }]);
    moved.close();
  });

  test('scenario 18: one that was moved aside before is kept', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    database(world.branch);
    world.branch.write('.dev-data/before-0002/data.db', 'older');

    await syncMain(world.context());

    expect(world.branch.read('.dev-data/before-0002/data.db')).toBe('older');
    expect(world.branch.exists('.dev-data/before-0002-2/data.db')).toBe(true);
  });

  test('scenario 18: our SQL was changed by hand under the same number and date', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.85.0');
    database(world.branch);
    const file = `${MIGRATIONS}/0001_mine.sql`;
    world.branch.write(file, `${world.branch.read(file)}\n--> statement-breakpoint\nINSERT INTO mine VALUES (1);`);
    await world.branch.commit('A row');

    expect(await syncMain(world.context())).toMatchObject({ changed: false });

    expect(world.branch.exists('.dev-data/before-0001/data.db')).toBe(true);
    expect(world.branch.exists('.dev-data/data.db')).toBe(false);
  });

  test('scenario 18: our migration was made again by hand on top of main', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    database(world.branch);
    const { branch } = world;
    await branch.git('fetch', '-q', 'origin');
    await branch.git('merge', '-q', '--no-commit', 'origin/main').catch(() => {});
    for (const file of ['package.json', 'package-lock.json', 'CHANGELOG.md', MIGRATIONS]) {
      await branch.git('rm', '-rqf', '--ignore-unmatch', file);
      await branch.git('checkout', '-q', 'origin/main', '--', file);
    }
    await branch.commit('Merge main by hand');
    const notTheFolderOfMainExactlySoAShortHistoryKeepsTheBranchCommits = schema({
      columns: 'extra: text(),',
      tables: table('mine'),
    });
    await branch.migrate('again', notTheFolderOfMainExactlySoAShortHistoryKeepsTheBranchCommits);
    await world.release('0.86.0');

    await syncMain(world.context());

    expect(branch.migrationFiles()).toEqual(['0000_first.sql', '0001_theirs.sql', '0002_again.sql']);
    expect(branch.exists('.dev-data/before-0002/data.db')).toBe(true);
  });

  test('scenario 19: one that did not run our migration is left alone', async () => {
    const world = await World.create();
    database(world.branch);
    const before = contentOf(world.branch, '.dev-data');
    await world.branch.migrate('mine', MINE);
    await world.release('0.84.1');
    await world.land('0.85.0', (other) => other.migrate('theirs', THEIRS));

    await syncMain(world.context());

    expect(contentOf(world.branch, '.dev-data')).toEqual(before);
    expect(fs.readdirSync(path.join(world.branch.root, '.dev-data')).sort()).toEqual([...DATABASE_FILES].sort());
  });

  test('scenario 19: one that ran the migration as it is now is left alone', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    await syncMain(world.context());
    database(world.branch);
    const before = contentOf(world.branch, '.dev-data');

    await syncMain(world.context());

    expect(contentOf(world.branch, '.dev-data')).toEqual(before);
  });

  test('scenario 20: an open app is asked to be closed, and is checked again', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    database(world.branch);
    const app = openAppOfTheWorktree(world);
    const head = await world.branch.git('rev-parse', 'HEAD');

    expect(await world.stopOf(syncMain(world.context()))).toContain('Close it');
    expect(await world.stopOf(syncMain(world.context()))).toContain('Close it');
    expect(await world.branch.git('rev-parse', 'HEAD')).toBe(head);
    expect(world.branch.exists('.dev-data/data.db')).toBe(true);

    app.close();
    await syncMain(world.context());
    expect(world.branch.exists('.dev-data/before-0002/data.db')).toBe(true);
  });

  test('scenario 20: an app opened during the sync keeps its database, and the branch is as it was', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    database(world.branch);
    const head = await world.branch.git('rev-parse', 'HEAD');
    const apps: Database.Database[] = [];
    world.before.set('git merge --ff-only', () => {
      apps.push(openAppOfTheWorktree(world));
    });

    expect(await world.stopOf(syncMain(world.context()))).toContain('Close it');

    expect(world.branch.exists('.dev-data/data.db')).toBe(true);
    expect(await world.branch.git('rev-parse', 'HEAD')).toBe(head);
    expect(await world.branch.git('status', '--porcelain')).toBe('');
    apps.forEach((app) => app.close());
  });

  test('scenario 17: a database that cannot be moved whole goes back, and the branch is as it was', async () => {
    const world = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    database(world.branch);
    const head = await world.branch.git('rev-parse', 'HEAD');
    const files = contentOf(world.branch, '.dev-data');
    const last = path.join(world.branch.root, '.dev-data/data.db-shm');
    const { rename } = promises;
    const spy = vi
      .spyOn(promises, 'rename')
      .mockImplementation((from, to) => (from === last ? Promise.reject(new Error('disk full')) : rename(from, to)));

    await expect(syncMain(world.context())).rejects.toThrow('disk full');
    spy.mockRestore();

    expect(await world.branch.git('rev-parse', 'HEAD')).toBe(head);
    expect(contentOf(world.branch, '.dev-data')).toEqual(files);
    expect(world.branch.exists('.dev-data/before-0002')).toBe(false);
  });
});
