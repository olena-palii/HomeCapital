import { parseArgs } from 'node:util';
import { checkRelease } from './check';
import { execIn, Stop, type Context } from './context';
import { runFullChecks } from './local-checks';
import { mergePullRequest } from './merge';
import { markReady } from './ready';
import { syncMain } from './sync';

const USAGE = `Usage, on the branch of a release:
  npm run sync:main      Bring main in and set the version, the changelog, and the migration number on top of it.
  npm run check:release  Check the version, the changelog, the pull request, and the migration. Changes nothing.
      -- --preliminary   Only that the version is higher than the one of main, which may have moved.
      -- --pr <number>   The pull request, where there is no branch to find it by.
  npm run check:all      The same as check:release, for the hook of a checkout older than check:full.
  npm run check:full     Every code check of the Quality gate, here: lint, types, all tests, build, e2e.
  npm run pr:ready       Sync, check the release, push, and open a ready pull request of the branch.
  npm run pr:merge       Sync when main moved, push, wait for the Quality gate, and squash-merge.`;

/** GitHub sets it in every run of a workflow. */
const IN_GATE = process.env.GITHUB_ACTIONS === 'true';

type Run = (ctx: Context) => Promise<unknown>;

/**
 * The command the arguments ask for.
 * @returns null when they are not right.
 */
function commandOf(args: string[]): Run | null {
  if (args.length === 1) {
    if (args[0] === 'sync') return syncMain;
    if (args[0] === 'full') return runFullChecks;
    if (args[0] === 'ready') return markReady;
    if (args[0] === 'merge') return mergePullRequest;
  }
  if (args[0] !== 'check') return null;
  let options: { preliminary?: boolean; pr?: string };
  try {
    options = parseArgs({
      args: args.slice(1),
      options: { preliminary: { type: 'boolean' }, pr: { type: 'string' } },
    }).values;
  } catch {
    return null;
  }
  const { preliminary, pr } = options;
  if (pr !== undefined && !/^\d+$/.test(pr)) return null;
  return (ctx) => checkRelease(ctx, { preliminary, pr: pr === undefined ? undefined : Number(pr), gate: IN_GATE });
}

/** Prints a reason to stop; on GitHub, as an error of the run. */
function report(message: string): void {
  // GitHub ends an error at the end of its line, so the rest of a long one goes on in the same line.
  const text = IN_GATE ? `::error::${message.replace(/%/g, '%25').replace(/\n/g, '%0A')}` : message;
  console.log(text);
}

const run = commandOf(process.argv.slice(2));
if (!run) {
  report(USAGE);
  process.exitCode = 1;
} else {
  const top = await execIn(process.cwd())('git', ['rev-parse', '--show-toplevel']);
  const root = top.stdout.trim();
  try {
    await run({
      root,
      exec: execIn(root),
      log: (line) => console.log(line),
      now: () => new Date(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
  } catch (err) {
    // A stop is an answer; anything else is a failure, and its place in the code helps.
    report(err instanceof Stop ? err.message : ((err as Error).stack ?? String(err)));
    process.exitCode = 1;
  }
}
