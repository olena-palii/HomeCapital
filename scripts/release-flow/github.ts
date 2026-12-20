import { failureOf, Stop, type Context } from './context';

/** A pull request, as `gh` gives it. */
export type PullRequest = {
  number: number;
  title: string;
  body: string;
  isDraft: boolean;
  /** `OPEN`, `MERGED`, or `CLOSED`. */
  state: string;
  /** The commit GitHub has for the branch. */
  headRefOid: string;
};

const FIELDS = 'number,title,body,isDraft,state,headRefOid';

/**
 * Runs the GitHub CLI.
 * @returns what it printed; throws when it fails.
 */
export async function gh(ctx: Context, args: string[], input?: string): Promise<string> {
  const result = await ctx.exec('gh', args, { input });
  if (result.code !== 0) throw failureOf(ctx.root, 'gh', args, result);
  return result.stdout;
}

/** The open pull request of a branch, or null when it has none. */
export async function pullRequestOf(ctx: Context, branch: string): Promise<PullRequest | null> {
  const list = await gh(ctx, ['pr', 'list', '--head', branch, '--state', 'open', '--json', FIELDS]);
  return (JSON.parse(list) as PullRequest[])[0] ?? null;
}

/** A pull request by its number. */
export async function pullRequest(ctx: Context, number: number): Promise<PullRequest> {
  return JSON.parse(await gh(ctx, ['pr', 'view', String(number), '--json', FIELDS])) as PullRequest;
}

/** The open pull request of a branch; stops when it has none. */
export async function requirePullRequest(ctx: Context, branch: string): Promise<PullRequest> {
  const pr = await pullRequestOf(ctx, branch);
  if (!pr) throw new Stop(`The branch ${branch} has no open pull request.`);
  return pr;
}

const GATE_WORKFLOW = 'Quality gate';
const GATE_JOB = 'Quality gate';

/** A run of a job, as `gh` gives it. */
type CheckRun = {
  name?: string;
  workflowName?: string;
  status?: string;
  conclusion?: string;
  startedAt?: string;
  detailsUrl?: string;
};

/** What the Quality gate says about a commit; `absent` when it has not started. */
export type GateState = { state: 'green' | 'running' | 'absent' } | { state: 'red'; conclusion: string; url: string };

/**
 * What the Quality gate says about a commit of a pull request.
 * @param commit - the commit; while GitHub shows another one, the gate of this one has not started.
 */
export async function latestGate(ctx: Context, number: number, commit: string): Promise<GateState> {
  const answer = await gh(ctx, ['pr', 'view', String(number), '--json', 'headRefOid,statusCheckRollup']);
  const { headRefOid, statusCheckRollup } = JSON.parse(answer) as {
    headRefOid: string;
    statusCheckRollup: CheckRun[] | null;
  };
  if (headRefOid !== commit) return { state: 'absent' };
  const jobs = (statusCheckRollup ?? []).filter(
    ({ workflowName, conclusion }) =>
      workflowName === GATE_WORKFLOW && conclusion !== 'SKIPPED' && conclusion !== 'CANCELLED',
  );
  if (jobs.length === 0) return { state: 'absent' };
  // GitHub lists the last job only when the ones before it have ended.
  const gates = jobs.filter(({ name }) => name === GATE_JOB);
  if (gates.length === 0 || jobs.some(({ status }) => status !== 'COMPLETED')) return { state: 'running' };
  const [last] = gates.sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
  return last.conclusion === 'SUCCESS'
    ? { state: 'green' }
    : { state: 'red', conclusion: last.conclusion ?? 'no result', url: last.detailsUrl ?? '' };
}
