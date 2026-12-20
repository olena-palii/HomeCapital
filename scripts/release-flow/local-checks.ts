import { reasonOf, Stop, type Context } from './context';

const TESTS_ON_BETTER_SQLITE3_BUILT_FOR_NODE = ['npm test', 'npm run test:seed'];
const BUILD_REBUILDS_BETTER_SQLITE3_FOR_ELECTRON = 'npm run build';
const E2E_RUNS_THE_BUILT_APP = 'npm run test:e2e';

const QUALITY_GATE_CHECKS = [
  'npm run lint',
  'npm run typecheck',
  'npm run check:circular',
  ...TESTS_ON_BETTER_SQLITE3_BUILT_FOR_NODE,
  BUILD_REBUILDS_BETTER_SQLITE3_FOR_ELECTRON,
  E2E_RUNS_THE_BUILT_APP,
];

const SHOWN_LAST_LINES_WHERE_THE_REASON_IS = 60;

export async function runFullChecks(ctx: Context): Promise<void> {
  for (const check of QUALITY_GATE_CHECKS) {
    ctx.log(check);
    const [program, ...args] = check.split(' ');
    const { code, output } = await ctx.exec(program, args);
    if (code !== 0) {
      const lines = reasonOf({ code, output }).split('\n').slice(-SHOWN_LAST_LINES_WHERE_THE_REASON_IS).join('\n');
      throw new Stop(`'${check}' failed. Fix it and run this again.\n${lines}`);
    }
  }
  ctx.log('Every check passed.');
}
