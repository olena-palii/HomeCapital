import { reasonOf, Stop, type Context } from './context';

// The build goes before e2e, which runs the built app, and after the tests: it rebuilds better-sqlite3 for Electron.
const QUALITY_GATE_CHECKS = [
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

export async function runFullChecks(ctx: Context): Promise<void> {
  for (const check of QUALITY_GATE_CHECKS) {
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
