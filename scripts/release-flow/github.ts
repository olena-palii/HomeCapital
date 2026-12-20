import { failureOf, Stop, type Context } from './context';

export type PullRequest = {
  number: number;
  title: string;
  body: string;
  isDraft: boolean;
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  headRefOid: CommitGitHubHasForTheBranch;
};

type CommitGitHubHasForTheBranch = string;

const FIELDS = 'number,title,body,isDraft,state,headRefOid';

export async function gh(ctx: Context, args: string[], input?: string): Promise<string> {
  const result = await ctx.exec('gh', args, { input });
  if (result.code !== 0) throw failureOf(ctx.root, 'gh', args, result);
  return result.stdout;
}

export async function pullRequestOf(ctx: Context, branch: string): Promise<PullRequest | null> {
  const list = await gh(ctx, ['pr', 'list', '--head', branch, '--state', 'open', '--json', FIELDS]);
  return (JSON.parse(list) as PullRequest[])[0] ?? null;
}

export async function pullRequest(ctx: Context, number: number): Promise<PullRequest> {
  return JSON.parse(await gh(ctx, ['pr', 'view', String(number), '--json', FIELDS])) as PullRequest;
}

export async function requirePullRequest(ctx: Context, branch: string): Promise<PullRequest> {
  const pr = await pullRequestOf(ctx, branch);
  if (!pr) throw new Stop(`The branch ${branch} has no open pull request.`);
  return pr;
}

const GATE_WORKFLOW = 'Quality gate';
const GATE_JOB = 'Quality gate';
const SKIPPED_ON_A_DRAFT_OR_CANCELLED_BY_A_NEWER_RUN = ['SKIPPED', 'CANCELLED'];

type CheckRun = {
  name?: string;
  workflowName?: string;
  status?: string;
  conclusion?: string;
  startedAt?: string;
  detailsUrl?: string;
};

type NotStarted = 'absent';

export type GateState = { state: 'green' | 'running' | NotStarted } | { state: 'red'; conclusion: string; url: string };

export async function latestGate(ctx: Context, number: number, commit: string): Promise<GateState> {
  const answer = await gh(ctx, ['pr', 'view', String(number), '--json', 'headRefOid,statusCheckRollup']);
  const { headRefOid, statusCheckRollup } = JSON.parse(answer) as {
    headRefOid: string;
    statusCheckRollup: CheckRun[] | null;
  };
  const gitHubShowsAnotherCommit = headRefOid !== commit;
  if (gitHubShowsAnotherCommit) return { state: 'absent' };
  const jobs = (statusCheckRollup ?? []).filter(
    ({ workflowName, conclusion }) =>
      workflowName === GATE_WORKFLOW && !SKIPPED_ON_A_DRAFT_OR_CANCELLED_BY_A_NEWER_RUN.includes(conclusion ?? ''),
  );
  if (jobs.length === 0) return { state: 'absent' };
  const gates = jobs.filter(({ name }) => name === GATE_JOB);
  const lastJobListedOnlyOnceTheOthersEnded = gates.length > 0;
  if (!lastJobListedOnlyOnceTheOthersEnded || jobs.some(({ status }) => status !== 'COMPLETED')) {
    return { state: 'running' };
  }
  const [last] = gates.sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
  return last.conclusion === 'SUCCESS'
    ? { state: 'green' }
    : { state: 'red', conclusion: last.conclusion ?? 'no result', url: last.detailsUrl ?? '' };
}
