import { descriptionProblems, releaseProblems } from './check';
import { releaseOf } from './changelog';
import { reasonOf, Stop, type Context } from './context';
import { commitOf, fetchMain, fileAt, git, releaseBranch, requireClean } from './git';
import { latestGate, pullRequest, requirePullRequest, type PullRequest } from './github';
import { push } from './ready';
import { syncMain } from './sync';
import { readVersion } from './version';

const ROUNDS_MAIN_MAY_MOVE_IN_A_ROW = 3;
const ROUNDS = ROUNDS_MAIN_MAY_MOVE_IN_A_ROW;

const LOOK_AT_THE_GATE_EVERY_MS = 15_000;
const LOOKS_UNTIL_IT_STARTS = 12;
const LOOKS_UNTIL_IT_ENDS = 120;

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
      const mainMovedBeforeThePushStartsTheGate = (await fetchMain(ctx)) !== main;
      if (mainMovedBeforeThePushStartsTheGate) continue;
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

async function requireMergeable(
  ctx: Context,
  number: number,
  branch: string,
  pushedThatGitHubMustHave: string,
): Promise<PullRequest> {
  const pr = await pullRequest(ctx, number);
  if (pr.state !== 'OPEN') throw new Stop(`Pull request #${number} is ${pr.state.toLowerCase()} already.`);
  if (pr.isDraft) {
    throw new Stop(`Pull request #${number} is a draft. When the user says it is ready, run 'npm run pr:ready'.`);
  }
  const askedFromGitSinceThePullRequestLagsAPush = (
    await git(ctx, ['ls-remote', 'origin', `refs/heads/${branch}`])
  ).split('\t')[0];
  if (askedFromGitSinceThePullRequestLagsAPush !== pushedThatGitHubMustHave) {
    throw new Stop(
      `This checkout and pull request #${number} do not have the same commits. Run 'git pull', or 'git push', which ` +
        'checks them, and then merge.',
    );
  }
  return pr;
}

async function waitForGate(ctx: Context, number: number, head: string, main: string): Promise<'green' | 'main moved'> {
  ctx.log('Waiting for the Quality gate.');
  for (let look = 1; look <= LOOKS_UNTIL_IT_ENDS; look += 1) {
    const gate = await latestGate(ctx, number, head);
    const lastLookAtMainBeforeTheMergeAfterTheGateAnswered = await fetchMain(ctx);
    if (lastLookAtMainBeforeTheMergeAfterTheGateAnswered !== main) return 'main moved';
    if (gate.state === 'green') return 'green';
    if (gate.state === 'red') {
      throw new Stop(`The Quality gate of #${number} is red: ${gate.conclusion}. Nothing was merged.\n${gate.url}`);
    }
    if (gate.state === 'absent' && look >= LOOKS_UNTIL_IT_STARTS) {
      throw new Stop(`The Quality gate of #${number} did not start on ${head.slice(0, 8)}. Nothing was merged.`);
    }
    await ctx.sleep(LOOK_AT_THE_GATE_EVERY_MS);
  }
  throw new Stop(`The Quality gate of #${number} still runs on ${head.slice(0, 8)}. Nothing was merged.`);
}

async function squash(
  ctx: Context,
  { number }: PullRequest,
  checkedHeadThatGitHubMustMatch: string,
  main: string,
): Promise<'merged' | 'main moved'> {
  const head = checkedHeadThatGitHubMustMatch;
  const version = readVersion(await fileAt(ctx, head, 'package.json'));
  const { name, notes } = releaseOf(await fileAt(ctx, head, 'CHANGELOG.md'), version)!;
  const authors = await coAuthors(ctx, main, head);
  const body = `${[notes, authors].filter(Boolean).join('\n\n')}\n`;
  const subject = ['--subject', `${name} (#${number})`, '--body-file', '-'];
  const args = ['pr', 'merge', String(number), '--squash', '--match-head-commit', head, ...subject];
  const { code, output } = await ctx.exec('gh', args, { input: body });

  const failedUnlessTheAnswerWasLostOnTheWay = code !== 0 && (await pullRequest(ctx, number)).state !== 'MERGED';
  if (failedUnlessTheAnswerWasLostOnTheWay) {
    if ((await fetchMain(ctx)) !== main) return 'main moved';
    throw new Stop(`GitHub did not merge #${number}: ${reasonOf({ code, output })}`);
  }
  ctx.log(`Merged #${number}: ${version} ${name}. The Version run on main tags it.`);
  return 'merged';
}

async function coAuthors(ctx: Context, main: string, head: string): Promise<string> {
  const format = '%(trailers:key=Co-authored-by,valueonly,unfold)';
  const names = (await git(ctx, ['log', `--format=${format}`, `${main}..${head}`])).split('\n').filter(Boolean);
  return [...new Set(names)].map((name) => `Co-authored-by: ${name}`).join('\n');
}
