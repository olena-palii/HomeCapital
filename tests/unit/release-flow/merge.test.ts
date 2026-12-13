import { afterAll, describe, expect, test } from 'vitest';
import { mergePullRequest } from '../../../scripts/release-flow/merge';
import { MIGRATIONS, removeWorlds, schema, section, SLOW, table, TODAY, VERSIONS, view, World } from './world';

afterAll(removeWorlds);

const MINE = schema({ tables: `${table('mine')}\n\n\n` });
const THEIRS = schema({ columns: 'extra: text(),' });

/** A release whose pull request is ready. */
async function ready(migration?: string, handEdits = '', version = migration ? '0.85.0' : '0.84.1'): Promise<World> {
  const world = await World.create();
  if (migration) await world.branch.migrate('mine', migration, handEdits);
  await world.release(version);
  await world.openPr({ isDraft: false });
  return world;
}

const merges = (world: World) => world.calls.filter((call) => call.startsWith('gh pr merge'));
const pushes = (world: World) => world.calls.filter((call) => call.startsWith('git push'));

/** Runs a step once, the first time its command comes. */
const once = (step: () => Promise<unknown>) => {
  let done = false;
  return async () => {
    if (done) return;
    done = true;
    await step();
  };
};

describe('pr:merge', SLOW, () => {
  test('scenario 1: a green gate and the same main are merged without another check', async () => {
    const world = await ready();
    world.branch.write('src/more.ts', 'more\n');
    await world.branch.commit('More\n\nCo-Authored-By: Claude <noreply@anthropic.com>');
    world.branch.write('src/more.ts', 'more and more\n');
    const head = await world.branch.commit('More\n\nCo-Authored-By: Claude <noreply@anthropic.com>');
    await world.branch.git('push', '-q', 'origin', 'my-release');

    await mergePullRequest(world.context());

    expect(world.github.merged).toEqual({
      subject: 'My Release (#7)',
      body: '### Added\n\n- My Release.\n\nCo-authored-by: Claude <noreply@anthropic.com>\n',
      sha: head,
    });
    expect(world.checks).toEqual([]);
    expect(pushes(world)).toEqual([]);
    // One commit on main, with everything of the release in it.
    expect(await world.remote.git('log', '--format=%s', 'main')).toBe('My Release (#7)\nBuilt-in Rules (#1)');
    expect(await world.onRemote('main', 'package.json')).toContain('0.84.1');
  });

  test('scenario 2: a release with a migration', async () => {
    const world = await ready(MINE);

    await mergePullRequest(world.context());

    expect(await world.onRemote('main', `${MIGRATIONS}/0001_mine.sql`)).toContain('CREATE TABLE `mine`');
  });

  test.each(VERSIONS)(
    'scenario 5d: a migration that only gets the next number goes on to the merge by itself, %s on %s',
    async (ours, mains, next) => {
      const world = await ready(MINE, '', ours);
      await world.land(mains, (other) => other.migrate('theirs', THEIRS));

      await mergePullRequest(world.context());

      expect(await world.onRemote('main', `${MIGRATIONS}/0002_mine.sql`)).toContain('CREATE TABLE `mine`');
      expect(await world.onRemote('main', 'package.json')).toContain(`"${next}"`);
      expect(world.checks).toHaveLength(7);
    },
  );

  test.each(VERSIONS)('scenario 5d: hand edits go on to the merge by themselves too, %s on %s', async (ours, mains) => {
    const world = await ready(MINE, '\n--> statement-breakpoint\nINSERT INTO `mine` VALUES (1);', ours);
    await world.land(mains, (other) => other.migrate('theirs', THEIRS));

    await mergePullRequest(world.context());

    expect(await world.onRemote('main', `${MIGRATIONS}/0002_mine.sql`)).toContain('INSERT INTO `mine` VALUES (1);');
  });

  test.each(VERSIONS)(
    'scenario 5d: SQL that has to be made again is never merged, and the user has to see it, %s on %s',
    async (ours, mains) => {
      const world = await ready(schema({ view: view('id', 'id > 0') }), '', ours);
      const before = await world.branch.state();
      const head = await world.remoteHead();
      await world.land(mains, (other) => other.migrate('theirs', schema({ view: view('id + 0 as id') })));

      const message = await world.stopOf(mergePullRequest(world.context()));

      expect(message).toContain('Show the new SQL to the user before anything is merged');
      expect(world.github.merged).toBeNull();
      expect(await world.remoteHead()).toBe(head);
      expect(await world.branch.state()).toBe(before);
      expect(world.checks).toEqual([]);
    },
  );

  test('scenario 6a: a main that moved after ready is brought in, checked, pushed, and merged', async () => {
    const world = await ready();
    await world.land('0.85.0', (other) => other.write('src/theirs.ts', 'theirs\n'));
    const head = await world.remoteHead();
    // The gate starts only after the push, and takes a while.
    let looks = 0;
    world.github.gate = (sha) => (sha === head ? 'SUCCESS' : (looks += 1) < 4 ? 'pending' : 'SUCCESS');

    await mergePullRequest(world.context());

    expect(looks).toBeGreaterThanOrEqual(4);
    expect(world.checks).toHaveLength(7);
    const merged = world.github.merged!.sha;
    expect(merged).not.toBe(head);
    expect(merged).toBe(await world.branch.git('rev-parse', 'HEAD'));
    const changelog = await world.onRemote('main', 'CHANGELOG.md');
    expect([...changelog.matchAll(/^## .*/gm)].map(([heading]) => heading).slice(0, 2)).toEqual([
      `## [0.85.1] - ${TODAY} - My Release`,
      '## [0.85.0] - 2026-12-11 - Release 0.85.0',
    ]);
    expect(await world.remote.git('log', '--format=%s', 'main')).toBe(
      'My Release (#7)\nRelease 0.85.0 (#0850)\nBuilt-in Rules (#1)',
    );
  });

  test('scenario 6a: a green gate of the commit before the push is not the gate of the new one', async () => {
    const world = await ready();
    const sha = await world.remoteHead();
    await world.land('0.84.1');
    world.before.set('git push', () => {
      world.github.late = { sha, looks: 2 };
    });
    world.github.gate = (commit) => (commit === sha ? 'SUCCESS' : 'FAILURE');

    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('is red');
    expect(merges(world)).toEqual([]);
  });

  test('scenario 6b: a main that moves while the checks run starts it over before anything is pushed', async () => {
    const world = await ready();
    await world.land('0.85.0');
    world.before.set(
      'npm run build',
      once(() => world.land('0.85.1')),
    );

    await mergePullRequest(world.context());

    expect(await world.onRemote('main', 'package.json')).toContain('0.85.2');
    expect(world.checks).toHaveLength(14);
    expect(pushes(world)).toHaveLength(1);
  });

  test('scenario 6b: a main that moves while the gate runs starts it over', async () => {
    const world = await ready();
    await world.land('0.84.1');
    const landing = once(() => world.land('0.84.2'));
    world.before.set('statusCheckRollup', landing);

    await mergePullRequest(world.context());

    expect(await world.onRemote('main', 'package.json')).toContain('0.84.3');
    expect(merges(world)).toHaveLength(1);
    expect(pushes(world)).toHaveLength(2);
  });

  test('scenario 6c: GitHub refuses a main that moved in the last second, and it starts over', async () => {
    const world = await ready();
    world.before.set(
      'gh pr merge',
      once(() => world.land('0.84.1')),
    );

    await mergePullRequest(world.context());

    expect(merges(world)).toHaveLength(2);
    expect(await world.onRemote('main', 'package.json')).toContain('0.84.2');
    expect(await world.onRemote('main', 'CHANGELOG.md')).toContain('Release 0.84.1');
  });

  test('scenario 6c: two pull requests that both add a section on top conflict in git, and only there', async () => {
    const world = await ready();
    // Not even the same version: only the place in the changelog.
    await world.other.git('pull', '-q', 'origin', 'main');
    world.other.addSection(section('0.85.0', 'Other'));
    await world.other.commit('Other (#8)');
    await world.other.git('push', '-q', 'origin', 'main');

    const merge = world.remote.git('merge-tree', '--write-tree', '--name-only', '--no-messages', 'main', 'my-release');

    await expect(merge).rejects.toThrow(/CHANGELOG\.md\s*$/);
  });

  test('scenario 6d: after three rounds in a row it stops and says so', async () => {
    const world = await ready();
    let patch = 0;
    world.before.set('gh pr merge', async () => {
      patch += 1;
      await world.land(`0.84.${patch}`);
    });

    const message = await world.stopOf(mergePullRequest(world.context()));

    expect(message).toContain('3 times in a row');
    expect(merges(world)).toHaveLength(3);
    expect(world.github.merged).toBeNull();
  });

  test('scenario 6e: a push in between is not merged unchecked', async () => {
    const world = await ready();
    const checked = await world.remoteHead();
    world.before.set('gh pr merge', async () => {
      await world.other.git('fetch', '-q', 'origin');
      await world.other.git('switch', '-q', 'my-release');
      world.other.write('src/unchecked.ts', 'unchecked\n');
      await world.other.commit('Unchecked');
      await world.other.git('push', '-q', 'origin', 'my-release');
    });

    const message = await world.stopOf(mergePullRequest(world.context()));

    expect(merges(world)[0]).toContain(`--match-head-commit ${checked}`);
    expect(message).toContain('Head branch was modified');
    expect(world.github.merged).toBeNull();
  });

  test('scenario 7: a conflict in another file stops it', async () => {
    const world = await ready();
    world.branch.write('src/app.ts', 'one\nmine\nthree\n');
    await world.branch.commit('Mine');
    await world.branch.git('push', '-q', 'origin', 'my-release');
    const before = await world.branch.state();
    await world.land('0.85.0', (other) => other.write('src/app.ts', 'one\ntheirs\nthree\n'));

    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('src/app.ts');
    expect(await world.branch.state()).toBe(before);
    expect(world.github.merged).toBeNull();
  });

  test('scenario 8: a check that fails after main was brought in: nothing is pushed or merged', async () => {
    const world = await ready();
    const head = await world.remoteHead();
    await world.land('0.85.0');
    world.before.set('npm run test:e2e', () => 'the window did not open');

    const message = await world.stopOf(mergePullRequest(world.context()));

    expect(message).toContain("'npm run test:e2e' failed");
    expect(message).toContain('the window did not open');
    expect(await world.remoteHead()).toBe(head);
    expect(world.github.merged).toBeNull();
  });

  test('scenario 9: a red gate is named, and nothing is merged', async () => {
    const world = await ready();
    world.github.gate = () => 'FAILURE';

    const message = await world.stopOf(mergePullRequest(world.context()));

    expect(message).toContain('FAILURE');
    expect(message).toContain('https://gate.example/1');
    expect(merges(world)).toEqual([]);
  });

  test('scenario 9: a gate that did not run, or does not end, is not a green one', async () => {
    const world = await ready();
    world.github.gate = () => 'none';
    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('did not start');

    world.github.gate = () => 'pending';
    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('still runs');
    expect(merges(world)).toEqual([]);
  });

  test('scenario 10: an old description is refused until it is updated', async () => {
    const world = await ready();
    world.github.pr!.body = 'Old.';

    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('The description of pull request #7');
    expect(merges(world)).toEqual([]);

    world.github.pr!.body = '### Added\n\n- My Release.';
    await mergePullRequest(world.context());
    expect(world.github.merged).not.toBeNull();
  });

  test('scenario 10: commits that are not in the pull request stop it', async () => {
    const world = await ready();
    world.branch.write('src/more.ts', 'more\n');
    await world.branch.commit('More');

    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('git push');
    expect(merges(world)).toEqual([]);
  });

  test('scenario 12: uncommitted changes stop it before anything else', async () => {
    const world = await ready();
    world.branch.write('src/new.ts', 'new\n');

    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('src/new.ts');
    expect(world.calls.filter((call) => /^(gh|npm|git fetch)/.test(call))).toEqual([]);
  });

  test('a draft is never merged', async () => {
    const world = await ready();
    world.github.pr!.isDraft = true;

    expect(await world.stopOf(mergePullRequest(world.context()))).toContain('is a draft');
    expect(merges(world)).toEqual([]);
    expect(world.github.pr!.isDraft).toBe(true);
  });
});
