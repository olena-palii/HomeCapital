import { descriptionProblems, releaseProblems } from './check';
import { releaseOf } from './changelog';
import { reasonOf, Stop, type Context } from './context';
import { commitOf, fetchMain, fileAt, git, releaseBranch, requireClean } from './git';
import { latestGate, pullRequest, requirePullRequest, type PullRequest } from './github';
import { runLocalChecks } from './local-checks';
import { push } from './ready';
import { syncMain } from './sync';
import { readVersion } from './version';

/** How many times in a row main may move before the merge gives up. */
const ROUNDS = 3;

/** How often the Quality gate is looked at, and for how long: until it starts, and until it ends. */
const LOOK_EVERY_MS = 15_000;
const LOOKS_TO_START = 12;
const LOOKS_TO_END = 120;

/**
 * Squash-merges the pull request of the branch. It must be ready.
 *
 * When main moved, it is brought in, everything is checked again, and the gate runs again, without asking; when main
 * moves meanwhile, that starts over. Only the commit that was checked is merged.
 */
export async function mergePullRequest(ctx: Context): Promise<void> {
  const branch = await releaseBranch(ctx);
  await requireClean(ctx);
  const { number } = await requirePullRequest(ctx, branch);
  const checked = await commitOf(ctx, 'HEAD');
  let pushed = checked;

  for (let round = 1; round <= ROUNDS; round += 1) {
    if (round > 1) ctx.log(`main has moved; starting over (${round} of ${ROUNDS}).`);
    const pr = await requireMergeable(ctx, number, branch, pushed);
    const { main, head } = await syncMain(ctx);
    const problems = [...(await releaseProblems(ctx, main)), ...(await descriptionProblems(ctx, pr))];
    if (problems.length > 0) throw new Stop(problems.join('\n'));

    if (head !== pushed) {
      await runLocalChecks(ctx);
      // A push starts the gate, so it waits until main has been looked at again.
      if ((await fetchMain(ctx)) !== main) continue;
      await push(ctx, head, branch);
      pushed = head;
    }
    if ((await waitForGate(ctx, number, head, main)) === 'main moved') continue;
    if ((await squash(ctx, pr, head, main)) === 'main moved') continue;
    return;
  }
  throw new Stop(
    `main moved ${ROUNDS} times in a row while pull request #${number} was checked, so it was not merged. ` +
      'Run this again when the other merges are done.',
  );
}

/**
 * The pull request, when it can be merged as it is here.
 * @param pushed - the commit the branch must have on GitHub.
 */
async function requireMergeable(ctx: Context, number: number, branch: string, pushed: string): Promise<PullRequest> {
  const pr = await pullRequest(ctx, number);
  if (pr.state !== 'OPEN') throw new Stop(`Pull request #${number} is ${pr.state.toLowerCase()} already.`);
  if (pr.isDraft) {
    throw new Stop(`Pull request #${number} is a draft. When the user says it is ready, run 'npm run pr:ready'.`);
  }
  // Asked from git: right after a push, the pull request may still name the commit before it.
  const remote = (await git(ctx, ['ls-remote', 'origin', `refs/heads/${branch}`])).split('\t')[0];
  if (remote !== pushed) {
    throw new Stop(
      `This checkout and pull request #${number} do not have the same commits. Run 'git pull', or 'git push', which ` +
        'checks them, and then merge.',
    );
  }
  return pr;
}

/**
 * Waits until the Quality gate is green on a commit.
 * @returns `main moved` as soon as it did: the gate says nothing then. Stops when the gate is red, does not start, or
 *   does not end.
 */
async function waitForGate(ctx: Context, number: number, head: string, main: string): Promise<'green' | 'main moved'> {
  ctx.log('Waiting for the Quality gate.');
  for (let look = 1; look <= LOOKS_TO_END; look += 1) {
    const gate = await latestGate(ctx, number, head);
    // Asked again after the gate answered: this is the last look at main before the merge.
    if ((await fetchMain(ctx)) !== main) return 'main moved';
    if (gate.state === 'green') return 'green';
    if (gate.state === 'red') {
      throw new Stop(`The Quality gate of #${number} is red: ${gate.conclusion}. Nothing was merged.\n${gate.url}`);
    }
    if (gate.state === 'absent' && look >= LOOKS_TO_START) {
      throw new Stop(`The Quality gate of #${number} did not start on ${head.slice(0, 8)}. Nothing was merged.`);
    }
    await ctx.sleep(LOOK_EVERY_MS);
  }
  throw new Stop(`The Quality gate of #${number} still runs on ${head.slice(0, 8)}. Nothing was merged.`);
}

/**
 * Merges the pull request as one commit, with the changelog section as its text.
 * @param head - the commit that was checked; GitHub refuses to merge another one.
 * @returns `main moved` when GitHub refused because of that.
 */
async function squash(
  ctx: Context,
  { number }: PullRequest,
  head: string,
  main: string,
): Promise<'merged' | 'main moved'> {
  const version = readVersion(await fileAt(ctx, head, 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, head, 'CHANGELOG.md'), version)!;
  const authors = await coAuthors(ctx, main, head);
  const body = `${[notes, authors].filter(Boolean).join('\n\n')}\n`;
  const subject = ['--subject', `${name} (#${number})`, '--body-file', '-'];
  const args = ['pr', 'merge', String(number), '--squash', '--match-head-commit', head, ...subject];
  const { code, output } = await ctx.exec('gh', args, { input: body });

  // An answer can be lost on the way, so a failure is compared with what GitHub has.
  if (code !== 0 && (await pullRequest(ctx, number)).state !== 'MERGED') {
    if ((await fetchMain(ctx)) !== main) return 'main moved';
    throw new Stop(`GitHub did not merge #${number}: ${reasonOf({ code, output })}`);
  }
  ctx.log(`Merged #${number}: ${version} ${name}. The Version run on main tags it.`);
  return 'merged';
}

/** The co-authors of the commits of the branch, each once, as lines for the commit on main. */
async function coAuthors(ctx: Context, main: string, head: string): Promise<string> {
  const format = '%(trailers:key=Co-authored-by,valueonly,unfold)';
  const names = (await git(ctx, ['log', `--format=${format}`, `${main}..${head}`])).split('\n').filter(Boolean);
  return [...new Set(names)].map((name) => `Co-authored-by: ${name}`).join('\n');
}
