import { descriptionProblems, releaseProblems } from './check';
import { releaseOf } from './changelog';
import { Stop, type Context } from './context';
import { fetchMain, fileAt, git, isAncestor, releaseBranch, requireClean } from './git';
import { gh, requirePullRequest, type PullRequest } from './github';
import { runLocalChecks } from './local-checks';
import { syncMain } from './sync';
import { readVersion } from './version';

/**
 * Marks the pull request of the branch ready: brings main in, checks everything, pushes, and takes the title and the
 * description from the changelog. A stop on the way leaves the pull request a draft, and nothing is pushed.
 */
export async function markReady(ctx: Context): Promise<void> {
  const branch = await releaseBranch(ctx);
  await requireClean(ctx);
  const pr = await requirePullRequest(ctx, branch);
  if (!pr.isDraft) throw new Stop(`Pull request #${pr.number} is ready already. 'npm run pr:merge' merges it.`);
  if (!(await isAncestor(ctx, pr.headRefOid, 'HEAD'))) {
    throw new Stop(`Pull request #${pr.number} has commits that are not in this checkout. Run 'git pull' first.`);
  }

  // What the author has to write is asked for first, before main is brought in.
  const missing = await releaseProblems(ctx, await fetchMain(ctx), { preliminary: true });
  if (missing.length > 0) throw new Stop(`${missing.join('\n')}\nPull request #${pr.number} stays a draft.`);

  const { main, head } = await syncMain(ctx);
  const problems = await releaseProblems(ctx, main);
  if (problems.length > 0) throw new Stop(`${problems.join('\n')}\nPull request #${pr.number} stays a draft.`);
  await runLocalChecks(ctx);

  if (pr.headRefOid !== head) await push(ctx, head, branch);
  // Before the pull request is ready: the Quality gate starts then, and reads them.
  if ((await descriptionProblems(ctx, pr)).length > 0) await describe(ctx, pr);
  await gh(ctx, ['pr', 'ready', String(pr.number)]);
  ctx.log(`Pull request #${pr.number} is ready. The Quality gate has started.`);
}

/**
 * Pushes a commit to the branch on GitHub; never by force.
 * @param commit - the commit that was checked, so nothing made after it is sent.
 */
export async function push(ctx: Context, commit: string, branch: string): Promise<void> {
  await git(ctx, ['push', '--quiet', 'origin', `${commit}:refs/heads/${branch}`]);
  ctx.log(`Pushed ${branch}.`);
}

/** Gives a pull request the title and the description of the changelog. */
async function describe(ctx: Context, pr: PullRequest): Promise<void> {
  const version = readVersion(await fileAt(ctx, 'HEAD', 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, 'HEAD', 'CHANGELOG.md'), version)!;
  await gh(ctx, ['pr', 'edit', String(pr.number), '--title', name, '--body-file', '-'], notes);
  ctx.log(`Updated the title and the description of #${pr.number} from the changelog.`);
}
