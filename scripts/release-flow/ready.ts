import { descriptionProblems, releaseProblems } from './check';
import { releaseOf } from './changelog';
import { Stop, type Context } from './context';
import { fetchMain, fileAt, git, isAncestor, releaseBranch, requireClean } from './git';
import { gh, pullRequest, pullRequestOf, type PullRequest } from './github';
import { syncMain } from './sync';
import { readVersion } from './version';

const LOOK_FOR_THE_PUSHED_COMMIT_EVERY_MS = 2_000;
const LOOKS_FOR_COMMIT = 30;

const MAX_BRANCH_LENGTH = 35;

export async function markReady(ctx: Context): Promise<void> {
  const branch = await releaseBranch(ctx);
  await requireClean(ctx);
  const pr = await pullRequestOf(ctx, branch);
  if (pr && !pr.isDraft) throw new Stop(`Pull request #${pr.number} is ready already. 'npm run pr:merge' merges it.`);
  if (pr && !(await isAncestor(ctx, pr.headRefOid, 'HEAD'))) {
    throw new Stop(`Pull request #${pr.number} has commits that are not in this checkout. Run 'git pull' first.`);
  }
  if (!pr && branch.length > MAX_BRANCH_LENGTH) {
    throw new Stop(
      `The branch name '${branch}' is ${branch.length} characters long; the limit is ${MAX_BRANCH_LENGTH}. Rename the ` +
        'branch (git branch -m <short-name>) and run this again.',
    );
  }
  const unchanged = pr ? `Pull request #${pr.number} stays a draft.` : 'No pull request was opened.';

  const missingThatTheAuthorWritesBeforeMainComesIn = await releaseProblems(ctx, await fetchMain(ctx), {
    preliminary: true,
  });
  const missing = missingThatTheAuthorWritesBeforeMainComesIn;
  if (missing.length > 0) throw new Stop(`${missing.join('\n')}\n${unchanged}`);

  const { main, head } = await syncMain(ctx);
  const problems = await releaseProblems(ctx, main);
  if (problems.length > 0) throw new Stop(`${problems.join('\n')}\n${unchanged}`);

  if (!pr) {
    await push(ctx, head, branch);
    await openPullRequest(ctx, branch, head);
    return;
  }
  if (pr.headRefOid !== head) {
    await push(ctx, head, branch);
    await waitUntilGitHubShowsItSoTheGateRunsOnIt(ctx, pr.number, head);
  }
  if ((await descriptionProblems(ctx, pr)).length > 0) await describe(ctx, pr);
  await gh(ctx, ['pr', 'ready', String(pr.number)]);
  ctx.log(`Pull request #${pr.number} is ready. The Quality gate has started.`);
}

async function openPullRequest(ctx: Context, branch: string, head: string): Promise<void> {
  const version = readVersion(await fileAt(ctx, head, 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, head, 'CHANGELOG.md'), version)!;
  const args = ['pr', 'create', '--base', 'main', '--head', branch, '--title', name, '--body-file', '-'];
  const url = (await gh(ctx, args, notes)).trim();
  ctx.log(`Opened ${url}. The Quality gate has started.`);
}

export async function push(ctx: Context, checkedCommitNothingAfterIt: string, branch: string): Promise<void> {
  await git(ctx, ['push', '--quiet', 'origin', `${checkedCommitNothingAfterIt}:refs/heads/${branch}`]);
  ctx.log(`Pushed ${branch}.`);
}

async function waitUntilGitHubShowsItSoTheGateRunsOnIt(ctx: Context, number: number, commit: string): Promise<void> {
  for (let look = 1; look <= LOOKS_FOR_COMMIT; look += 1) {
    if ((await pullRequest(ctx, number)).headRefOid === commit) return;
    await ctx.sleep(LOOK_FOR_THE_PUSHED_COMMIT_EVERY_MS);
  }
  throw new Stop(
    `Pull request #${number} does not show the pushed commit ${commit.slice(0, 8)} yet, so it stays a draft. ` +
      'Run this again in a minute.',
  );
}

async function describe(ctx: Context, pr: PullRequest): Promise<void> {
  const version = readVersion(await fileAt(ctx, 'HEAD', 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, 'HEAD', 'CHANGELOG.md'), version)!;
  await gh(ctx, ['pr', 'edit', String(pr.number), '--title', name, '--body-file', '-'], notes);
  ctx.log(`Updated the title and the description of #${pr.number} from the changelog.`);
}
