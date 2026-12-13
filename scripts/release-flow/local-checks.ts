import { reasonOf, Stop, type Context } from './context';
import { commitOf, requireClean } from './git';

/**
 * Every local check. The Quality gate runs only a part of them, so a problem is found here.
 *
 * The build goes before e2e, which runs the built app, and after the tests: it rebuilds better-sqlite3 for Electron.
 */
const CHECKS = [
  'npm run lint',
  'npm run typecheck',
  'npm run check:circular',
  'npm test',
  'npm run test:seed',
  'npm run build',
  'npm run test:e2e',
];

/** How much of the output of a failed check is shown: the end, where the reason is. */
const SHOWN_LINES = 60;

/**
 * Runs every local check on the last commit; stops at the first one that fails, with the end of its output, and when
 * the files or the commit changed meanwhile, as the checks did not see the change then.
 */
export async function runLocalChecks(ctx: Context): Promise<void> {
  const head = await commitOf(ctx, 'HEAD');
  for (const check of CHECKS) {
    ctx.log(check);
    const [program, ...args] = check.split(' ');
    const { code, output } = await ctx.exec(program, args);
    if (code !== 0) {
      const lines = reasonOf({ code, output }).split('\n').slice(-SHOWN_LINES).join('\n');
      throw new Stop(`'${check}' failed, so nothing was sent to GitHub. Fix it and run this again.\n${lines}`);
    }
  }
  await requireClean(ctx);
  if ((await commitOf(ctx, 'HEAD')) !== head) {
    throw new Stop('The branch got another commit while the checks ran, so it is not checked. Run this again.');
  }
}
