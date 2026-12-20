import { afterAll, describe, expect, test } from 'vitest';
import { markReady } from '../../../scripts/release-flow/ready';
import {
  database,
  MIGRATIONS,
  removeWorlds,
  schema,
  section,
  SLOW,
  table,
  TODAY,
  VERSIONS,
  view,
  World,
} from './world';

afterAll(removeWorlds);

const MINE = schema({ tables: `${table('mine')}\n\n\n` });
const THEIRS = schema({ columns: 'extra: text(),' });

/** Checks that nothing left this computer: the pull request is a draft, and its branch is as it was. */
async function expectNothingSent(world: World, head: string): Promise<void> {
  expect(world.github.pr!.isDraft).toBe(true);
  expect(await world.remoteHead()).toBe(head);
  expect(world.calls.filter((call) => /^git push|^gh pr (edit|ready)/.test(call))).toEqual([]);
}

describe('pr:ready', SLOW, () => {
  test('scenario 1: a release that is right is checked and marked ready, and nothing in it changes', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    const before = await world.branch.state();

    await markReady(world.context());

    expect(world.github.pr!.isDraft).toBe(false);
    // The code is checked by the Quality gate, which starts when the pull request is ready.
    expect(world.checks).toEqual([]);
    expect(await world.branch.state()).toBe(before);
    expect(world.calls.filter((call) => /^git push|^gh pr edit/.test(call))).toEqual([]);
  });

  test('scenario 2: a release with a migration', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.85.0');
    await world.openPr();

    await markReady(world.context());

    expect(world.github.pr!.isDraft).toBe(false);
    expect(world.calls.filter((call) => call.startsWith('drizzle-kit'))).toHaveLength(1);
  });

  test('scenario 3: a version that was not set stops it; after it is set, it goes through', async () => {
    const world = await World.create();
    world.branch.write('src/mine.ts', 'mine\n');
    const head = await world.branch.commit('Mine');
    await world.openPr();
    await world.land('0.84.1');

    expect(await world.stopOf(markReady(world.context()))).toContain('The version is not set');
    await expectNothingSent(world, head);
    expect(world.checks).toEqual([]);
    // It stops before main is brought in, so there is nothing to look through but what is asked for.
    expect(await world.branch.git('rev-parse', 'HEAD')).toBe(head);

    await world.release();
    await markReady(world.context());
    expect(world.github.pr!.isDraft).toBe(false);
    expect(await world.remoteHead()).toBe(await world.branch.git('rev-parse', 'HEAD'));
  });

  test('scenario 4: a missing section stops it; after it is added, it becomes the title and the description', async () => {
    const world = await World.create();
    world.branch.setVersion('0.84.1');
    const head = await world.branch.commit('Mine');
    await world.openPr({ title: 'Draft', body: 'Later.' });

    expect(await world.stopOf(markReady(world.context()))).toContain('CHANGELOG.md has no section of 0.84.1');
    await expectNothingSent(world, head);

    world.branch.addSection(section('0.84.1', 'Quick Fix', '### Fixed\n\n- A bug.'));
    await world.branch.commit('Section');
    await markReady(world.context());
    expect(world.github.pr).toMatchObject({ title: 'Quick Fix', body: '### Fixed\n\n- A bug.', isDraft: false });
  });

  test('a main that moved is brought in and pushed before the pull request is ready', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    await world.land('0.85.0');

    await markReady(world.context());

    expect(await world.onRemote('my-release', 'CHANGELOG.md')).toContain(`## [0.85.1] - ${TODAY} - My Release`);
    const at = (call: string) => world.calls.findIndex((made) => made.startsWith(call));
    expect(at('git push')).toBeLessThan(at('gh pr ready'));
  });

  test.each(VERSIONS)(
    'scenario 5a: a migration gets the next number and goes through, %s on %s',
    async (ours, mains) => {
      const world = await World.create();
      await world.branch.migrate('mine', MINE);
      await world.release(ours);
      await world.openPr();
      const sql = world.branch.read(`${MIGRATIONS}/0001_mine.sql`);
      await world.land(mains, (other) => other.migrate('theirs', THEIRS));
      database(world.branch);

      await markReady(world.context());

      expect(`${await world.onRemote('my-release', `${MIGRATIONS}/0002_mine.sql`)}\n`).toBe(`${sql.trimEnd()}\n`);
      expect(world.github.pr!.isDraft).toBe(false);
      expect(world.branch.exists('.dev-data/before-0002/data.db')).toBe(true);
    },
  );

  test.each(VERSIONS)('scenario 5c: a migration that has to be made again stops it, %s on %s', async (ours, mains) => {
    const world = await World.create();
    await world.branch.migrate('mine', schema({ view: view('id', 'id > 0') }));
    await world.release(ours);
    await world.openPr();
    const before = await world.branch.state();
    const head = await world.remoteHead();
    await world.land(mains, (other) => other.migrate('theirs', schema({ view: view('id + 0 as id') })));

    expect(await world.stopOf(markReady(world.context()))).toContain('id + 0 as id');
    await expectNothingSent(world, head);
    expect(await world.branch.state()).toBe(before);
  });

  test('it is marked ready only once GitHub shows the pushed commit, so the gate runs on that one', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    const sha = await world.remoteHead();
    await world.land('0.85.0');
    world.before.set('git push', () => {
      world.github.late = { sha, looks: 3 };
    });
    let looksLeft: number | undefined;
    world.before.set('gh pr ready', () => {
      looksLeft = world.github.late!.looks;
    });

    await markReady(world.context());

    expect(looksLeft).toBeLessThan(0);
    expect(world.github.pr!.isDraft).toBe(false);
  });

  test('a pushed commit GitHub does not show stops it, and the pull request stays a draft', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    const sha = await world.remoteHead();
    await world.land('0.85.0');
    world.before.set('git push', () => {
      world.github.late = { sha, looks: Infinity };
    });

    expect(await world.stopOf(markReady(world.context()))).toContain('does not show the pushed commit');
    expect(world.github.pr!.isDraft).toBe(true);
  });

  test('scenario 12: uncommitted changes stop it before anything else', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    world.branch.write('src/new.ts', 'new\n');

    expect(await world.stopOf(markReady(world.context()))).toContain('src/new.ts');
    expect(world.calls.filter((call) => /^(gh|npm|git fetch)/.test(call))).toEqual([]);
  });

  test('scenario 14: two new migrations stop it', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.branch.migrate('more', `${MINE}${table('more')}`);
    await world.release('0.85.0');
    await world.openPr();

    expect(await world.stopOf(markReady(world.context()))).toContain('2 new migrations');
    expect(world.github.pr!.isDraft).toBe(true);
  });

  test('a branch without a pull request is brought up to date, pushed, and opened ready with the changelog', async () => {
    const world = await World.create();
    await world.release();
    await world.land('0.85.0');

    await markReady(world.context());

    expect(world.github.pr).toMatchObject({ title: 'My Release', body: '### Added\n\n- My Release.', isDraft: false });
    expect(await world.remoteHead()).toBe(await world.branch.git('rev-parse', 'HEAD'));
    expect(await world.onRemote('my-release', 'package.json')).toContain('0.85.1');
    const at = (call: string) => world.calls.findIndex((made) => made.startsWith(call));
    expect(at('git push')).toBeLessThan(at('gh pr create'));
  });

  test('a release that is not right opens no pull request and pushes nothing', async () => {
    const world = await World.create();
    world.branch.write('src/mine.ts', 'mine\n');
    await world.branch.commit('Mine');

    const message = await world.stopOf(markReady(world.context()));

    expect(message).toContain('The version is not set');
    expect(message).toContain('No pull request was opened.');
    expect(world.github.pr).toBeNull();
    expect(world.calls.filter((call) => /^git push|^gh pr create/.test(call))).toEqual([]);
  });

  test('a branch name too long to keep opens no pull request', async () => {
    const world = await World.create();
    await world.release();
    await world.branch.git('branch', '-m', 'claude/a-name-that-is-far-too-long-to-keep');

    expect(await world.stopOf(markReady(world.context()))).toContain('the limit is 35');
    expect(world.github.pr).toBeNull();
  });

  test('a pull request that is ready already stops it', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr({ isDraft: false });

    expect(await world.stopOf(markReady(world.context()))).toContain('ready already');
  });

  test('commits of the pull request that are not here stop it', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    await world.other.git('fetch', '-q', 'origin');
    await world.other.git('switch', '-q', 'my-release');
    world.other.write('src/other.ts', 'other\n');
    await world.other.commit('Other');
    await world.other.git('push', '-q', 'origin', 'my-release');

    expect(await world.stopOf(markReady(world.context()))).toContain('git pull');
    expect(world.github.pr!.isDraft).toBe(true);
  });
});
