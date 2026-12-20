import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { checkRelease } from '../../../scripts/release-flow/check';
import type { Context } from '../../../scripts/release-flow/context';
import { mergePullRequest } from '../../../scripts/release-flow/merge';
import { markReady } from '../../../scripts/release-flow/ready';
import { syncMain } from '../../../scripts/release-flow/sync';
import { removeWorlds, SLOW, World, type Checkout } from './world';

afterAll(removeWorlds);

const cutOf = ({ root }: Checkout) => {
  const file = path.join(root, '.git/shallow');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null;
};

async function releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain(): Promise<World> {
  const world = await World.create();
  await world.land('0.84.1');
  await world.branch.git('pull', '-q', '--ff-only', 'origin', 'main');
  await world.release('0.85.0');
  await world.openPr();
  return world;
}

const COMMANDS: [name: string, run: (ctx: Context) => Promise<unknown>, isDraft: boolean][] = [
  ['sync:main', syncMain, true],
  ['check:release', checkRelease, true],
  ['pr:ready', markReady, true],
  ['pr:merge', mergePullRequest, false],
];

describe('a clone whose history is cut', SLOW, () => {
  test.each(COMMANDS)('%s works when the common commit is there', async (name, run, isDraft) => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    world.github.pr!.isDraft = isDraft;
    const clone = await world.shallowClone(2);
    const cut = cutOf(clone);
    expect(cut).not.toBeNull();
    const changesNothingSoItIsAskedAboutABranchThatHasMain = name === 'check:release';
    if (!changesNothingSoItIsAskedAboutABranchThatHasMain) await world.land('0.85.0');

    await run(world.context(clone));

    expect(cutOf(clone)).toBe(cut);
    expect(world.calls.filter((call) => /--depth|unshallow/.test(call))).toEqual([]);
    if (name !== 'check:release') expect(clone.versions()).toEqual(['0.86.0', '0.86.0', '0.86.0']);
    if (name === 'pr:ready') expect(world.github.pr!.isDraft).toBe(false);
    if (name === 'pr:merge') expect(world.github.merged).not.toBeNull();
  });

  test('check:release finds that the newest main is not in the branch', async () => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    const clone = await world.shallowClone(2);
    const cut = cutOf(clone);
    await world.land('0.85.0');

    const message = await world.stopOf(checkRelease(world.context(clone)));

    expect(message).toContain('main has moved to 0.85.0');
    expect(cutOf(clone)).toBe(cut);
  });

  const WITHOUT_THE_COMMIT_THE_BRANCH_AND_MAIN_SHARE: [name: string, make: (world: World) => Promise<Checkout>][] = [
    ['cut in the branch', (world) => world.shallowClone(1)],
    [
      'cut at the newest main',
      async (world) => {
        const clone = await world.shallowClone(2);
        await clone.git('fetch', '-q', '--depth=1', 'origin', '+refs/heads/main:refs/remotes/origin/main');
        return clone;
      },
    ],
  ];

  test.each(
    WITHOUT_THE_COMMIT_THE_BRANCH_AND_MAIN_SHARE.flatMap(([how, make]) =>
      COMMANDS.map(([name, ...command]) => [name, how, make, ...command] as const),
    ),
  )('%s stops when the common commit is missing: %s', async (_, __, make, run, isDraft) => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    world.github.pr!.isDraft = isDraft;
    await world.land('0.85.0');
    const clone = await make(world);
    const [cut, before, head] = [cutOf(clone), await clone.state(), await world.remoteHead()];

    const message = await world.stopOf(run(world.context(clone)));

    expect(message).toContain('This clone is incomplete');
    expect(message).toContain('git fetch --unshallow');
    expect(cutOf(clone)).toBe(cut);
    expect(await clone.state()).toBe(before);
    expect(world.calls.filter((call) => /--depth|unshallow|^git push|^npm/.test(call))).toEqual([]);
    expect(await world.remoteHead()).toBe(head);
    expect(world.github.merged).toBeNull();
  });

  test('a cut in the own commits of the branch stops it, also when the common commit is there', async () => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    await world.land('0.85.0');
    await syncMain(world.context());
    await world.branch.git('push', '-q', 'origin', 'my-release');
    const cutBeforeTheMergeOfMainAndTheTwoCommitsItMerged = 2;
    const clone = await world.shallowClone(cutBeforeTheMergeOfMainAndTheTwoCommitsItMerged);

    expect(await world.stopOf(syncMain(world.context(clone)))).toContain('This clone is incomplete');
  });
});

describe('outside the Quality gate', SLOW, () => {
  test('check:release with the number of a pull request does not cut a whole clone', async () => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    await world.land('0.85.0');

    expect(await world.stopOf(checkRelease(world.context(), { pr: 7 }))).toContain('main has moved to 0.85.0');

    expect(cutOf(world.checkout)).toBeNull();
    expect(world.calls.filter((call) => call.includes('--depth'))).toEqual([]);
  });

  test.each(['git fetch', 'git commit-tree'])('a failure of %s without a word says what to run', async (command) => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    await world.land('0.85.0');
    world.before.set(command, () => '');

    const name = command.split(' ')[1];
    await expect(syncMain(world.context())).rejects.toThrow(
      new RegExp(
        `git ${name} failed: it ended with code 1 and no message\\. To look into it, run in .*worktree:\\s+git ${name} `,
      ),
    );
  });

  test('a failure of gh without a word says what to run', async () => {
    const world = await releasedOn0841WithHistoryBeforeTheCommitItSharesWithMain();
    world.before.set('gh pr list', () => '');

    await expect(markReady(world.context())).rejects.toThrow(/no message\. To look into it, run in .*:\s+gh pr list/);
  });
});
