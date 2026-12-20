import { reasonOf, Stop, type Context } from './context';

/**
 * Every code check of the Quality gate, run here without caches. Nothing runs them on its own: the gate does, and
 * `npm run check:full` runs them on this computer when asked.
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

/** Runs every check on the files as they are; stops at the first one that fails, with the end of its output. */
export async function runFullChecks(ctx: Context): Promise<void> {
  for (const check of CHECKS) {
    ctx.log(check);
    const [program, ...args] = check.split(' ');
    const { code, output } = await ctx.exec(program, args);
    if (code !== 0) {
      const lines = reasonOf({ code, output }).split('\n').slice(-SHOWN_LINES).join('\n');
      throw new Stop(`'${check}' failed. Fix it and run this again.\n${lines}`);
    }
  }
  ctx.log('Every check passed.');
}
