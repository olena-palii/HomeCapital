import { descriptionProblems, releaseProblems } from './check';
import { releaseOf } from './changelog';
import { Stop, type Context } from './context';
import { fetchMain, fileAt, git, isAncestor, releaseBranch, requireClean } from './git';
import { gh, pullRequest, pullRequestOf, type PullRequest } from './github';
import { syncMain } from './sync';
import { readVersion } from './version';

/** How often, and how many times, GitHub is asked whether it shows a pushed commit. */
const LOOK_EVERY_MS = 2_000;
const LOOKS_FOR_COMMIT = 30;

/** The longest name of a branch, with its prefix: a branch cannot be renamed once it has a pull request. */
const BRANCH_LIMIT = 35;

/**
 * Makes the branch a ready pull request: brings main in, checks the release, pushes, and opens the pull request with
 * the title and the description of the changelog, or marks a draft one ready and gives it those. A stop on the way
 * pushes nothing and opens nothing. The code is checked by the Quality gate, which runs on every push.
 */
export async function markReady(ctx: Context): Promise<void> {
  const branch = await releaseBranch(ctx);
  await requireClean(ctx);
  const pr = await pullRequestOf(ctx, branch);
  if (pr && !pr.isDraft) throw new Stop(`Pull request #${pr.number} is ready already. 'npm run pr:merge' merges it.`);
  if (pr && !(await isAncestor(ctx, pr.headRefOid, 'HEAD'))) {
    throw new Stop(`Pull request #${pr.number} has commits that are not in this checkout. Run 'git pull' first.`);
  }
  if (!pr && branch.length > BRANCH_LIMIT) {
    throw new Stop(
      `The branch name '${branch}' is ${branch.length} characters long; the limit is ${BRANCH_LIMIT}. Rename the ` +
        'branch (git branch -m <short-name>) and run this again.',
    );
  }
  const unchanged = pr ? `Pull request #${pr.number} stays a draft.` : 'No pull request was opened.';

  // What the author has to write is asked for first, before main is brought in.
  const missing = await releaseProblems(ctx, await fetchMain(ctx), { preliminary: true });
  if (missing.length > 0) throw new Stop(`${missing.join('\n')}\n${unchanged}`);

  const { main, head } = await syncMain(ctx);
  const problems = await releaseProblems(ctx, main);
  if (problems.length > 0) throw new Stop(`${problems.join('\n')}\n${unchanged}`);

  if (!pr) {
    await push(ctx, head, branch);
    await open(ctx, branch, head);
    return;
  }
  if (pr.headRefOid !== head) {
    await push(ctx, head, branch);
    await waitForCommit(ctx, pr.number, head);
  }
  if ((await descriptionProblems(ctx, pr)).length > 0) await describe(ctx, pr);
  await gh(ctx, ['pr', 'ready', String(pr.number)]);
  ctx.log(`Pull request #${pr.number} is ready. The Quality gate has started.`);
}

/** Opens a ready pull request of the branch into main, with the title and the description of the changelog. */
async function open(ctx: Context, branch: string, head: string): Promise<void> {
  const version = readVersion(await fileAt(ctx, head, 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, head, 'CHANGELOG.md'), version)!;
  const args = ['pr', 'create', '--base', 'main', '--head', branch, '--title', name, '--body-file', '-'];
  const url = (await gh(ctx, args, notes)).trim();
  ctx.log(`Opened ${url}. The Quality gate has started.`);
}

/**
 * Pushes a commit to the branch on GitHub; never by force.
 * @param commit - the commit that was checked, so nothing made after it is sent.
 */
export async function push(ctx: Context, commit: string, branch: string): Promise<void> {
  await git(ctx, ['push', '--quiet', 'origin', `${commit}:refs/heads/${branch}`]);
  ctx.log(`Pushed ${branch}.`);
}

/**
 * Waits until a pull request shows a pushed commit. GitHub takes a moment for it, and marked ready before that, the
 * Quality gate would run on the commit before.
 */
async function waitForCommit(ctx: Context, number: number, commit: string): Promise<void> {
  for (let look = 1; look <= LOOKS_FOR_COMMIT; look += 1) {
    if ((await pullRequest(ctx, number)).headRefOid === commit) return;
    await ctx.sleep(LOOK_EVERY_MS);
  }
  throw new Stop(
    `Pull request #${number} does not show the pushed commit ${commit.slice(0, 8)} yet, so it stays a draft. ` +
      'Run this again in a minute.',
  );
}

/** Gives a pull request the title and the description of the changelog. */
async function describe(ctx: Context, pr: PullRequest): Promise<void> {
  const version = readVersion(await fileAt(ctx, 'HEAD', 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, 'HEAD', 'CHANGELOG.md'), version)!;
  await gh(ctx, ['pr', 'edit', String(pr.number), '--title', name, '--body-file', '-'], notes);
  ctx.log(`Updated the title and the description of #${pr.number} from the changelog.`);
}
