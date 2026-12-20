import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { execIn, type Result } from '../../../scripts/release-flow/context';
import { ENV, removeWorlds, SLOW, World } from './world';

afterAll(removeWorlds);

const PROJECT = path.resolve(__dirname, '../../..');

/**
 * Puts programs that only write down how they were called in front of the real `gh`, `npm`, and `npx`.
 * @param answers - what a program prints, and the code it ends with.
 * @returns the variables to run something with, and the calls so far.
 */
function fakePrograms(world: World, answers: Record<string, { prints?: string; code?: number }> = {}) {
  const folder = path.join(world.folder, 'bin');
  const log = path.join(world.folder, 'calls.txt');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(log, '');
  for (const program of ['gh', 'npm', 'npx']) {
    const { prints = '', code = 0 } = answers[program] ?? {};
    const script = `#!/bin/bash\necho "${program} $*" >> '${log}'\necho '${prints}'\nexit ${code}\n`;
    fs.writeFileSync(path.join(folder, program), script, { mode: 0o755 });
  }
  return {
    env: { ...ENV, PATH: `${folder}:${process.env.PATH}` },
    calls: () => fs.readFileSync(log, 'utf-8').split('\n').filter(Boolean),
  };
}

describe('the commands of package.json', SLOW, () => {
  const run = (world: World, args: string[], env: Record<string, string> = ENV, at = world.branch): Promise<Result> =>
    execIn(at.root, env)(path.join(PROJECT, 'node_modules/.bin/tsx'), [
      path.join(PROJECT, 'scripts/release-flow/cli.ts'),
      ...args,
    ]);

  test('each of them starts its command', () => {
    const { scripts } = JSON.parse(fs.readFileSync(path.join(PROJECT, 'package.json'), 'utf-8')) as {
      scripts: Record<string, string>;
    };
    const cli = 'tsx scripts/release-flow/cli.ts';
    expect(scripts).toMatchObject({
      'sync:main': `${cli} sync`,
      'check:release': `${cli} check`,
      // The hook of a checkout older than check:full still runs check:all, which is the release check now.
      'check:all': `${cli} check`,
      'check:full': `${cli} full`,
      'pr:ready': `${cli} ready`,
      'pr:merge': `${cli} merge`,
    });
  });

  test('sync brings main in, from any folder of the checkout, and check ends with 0', async () => {
    const world = await World.create();
    await world.release();
    await world.land('0.84.1');
    const { env } = fakePrograms(world, { gh: { prints: '[]' } });

    const synced = await run(world, ['sync'], env);
    expect(synced.output).toContain('version 0.84.2');
    expect(synced.code).toBe(0);
    expect(world.branch.versions()[0]).toBe('0.84.2');

    const checked = await run(world, ['check'], env);
    expect(checked.output).toContain('Release 0.84.2 is right');
    expect(checked.code).toBe(0);
    expect(checked.stderr).toBe('');
  });

  test('scenario 11: in the Quality gate, each problem is an error of the run', async () => {
    const world = await World.create();
    await world.release('0.84.2');
    await world.openPr();
    const gate = await world.gateCheckout();
    const { env } = fakePrograms(world, { gh: { prints: JSON.stringify({ ...world.github.pr, headRefOid: 'x' }) } });

    const { code, output } = await run(world, ['check', '--pr', '7'], { ...env, GITHUB_ACTIONS: 'true' }, gate);

    expect(code).toBe(1);
    expect(output).toMatch(/^::error::The version 0\.84\.2 does not follow 0\.84\.0/m);
  });

  test('scenario 12: check stops at uncommitted changes before anything else', async () => {
    const world = await World.create();
    await world.release();
    world.branch.write('src/new.ts', 'new\n');
    const { env, calls } = fakePrograms(world);

    const { code, output } = await run(world, ['check'], env);

    expect(code).toBe(1);
    expect(output).toContain('src/new.ts');
    expect(calls()).toEqual([]);
  });

  test('full runs every check of the Quality gate and stops at the first one that fails', async () => {
    const world = await World.create();
    const passing = fakePrograms(world);
    expect((await run(world, ['full'], passing.env)).code).toBe(0);
    expect(passing.calls()).toEqual([
      'npm run lint',
      'npm run typecheck',
      'npm run check:circular',
      'npm test',
      'npm run test:seed',
      'npm run build',
      'npm run test:e2e',
    ]);

    const failing = fakePrograms(world, { npm: { prints: 'It is wrong.', code: 1 } });
    const { code, output } = await run(world, ['full'], failing.env);
    expect(code).toBe(1);
    expect(output).toContain("'npm run lint' failed");
    expect(output).toContain('It is wrong.');
    expect(failing.calls()).toHaveLength(1);
  });

  test.each([[['merge', '7']], [['check', '--pr', 'seven']], [['chekc']], [[]]])(
    'refuses %j and shows how to use it',
    async (args) => {
      const world = await World.create();

      const { code, output } = await run(world, args);

      expect(code).toBe(1);
      expect(output).toContain('Usage');
    },
  );
});

describe('the hook before a command', SLOW, () => {
  const HOOK = path.join(PROJECT, '.claude/hooks/check-before-pr.sh');
  const READY = '{"state":"OPEN","isDraft":false}';

  /** Gives the hook a command, as Claude Code does. */
  const hook = (world: World, command: string, env: Record<string, string>): Promise<Result> =>
    execIn(world.branch.root, env)(HOOK, [], {
      input: JSON.stringify({ tool_input: { command }, cwd: world.branch.root }),
    });

  test.each([
    ['gh pr ready 7', 'npm run pr:ready'],
    ['gh pr ready', 'npm run pr:ready'],
    ['rtk gh  pr  ready 7', 'npm run pr:ready'],
    ['gh pr ready 7 && gh pr ready 8 --undo', 'npm run pr:ready'],
    ['gh pr merge 7 --squash --match-head-commit abc', 'npm run pr:merge'],
    ['cd x && gh -R owner/repo pr merge 7', 'npm run pr:merge'],
    ['gh pr \\\n  merge 7', 'npm run pr:merge'],
  ])('%j is blocked and the command to use is named', async (command, instead) => {
    const world = await World.create();
    const { env, calls } = fakePrograms(world);

    const { code, stderr } = await hook(world, command, env);

    expect(code).toBe(2);
    expect(stderr).toContain(instead);
    expect(calls()).toEqual([]);
  });

  test.each([
    ['gh pr ready 7 --undo'],
    ['npm run pr:ready'],
    ['npm run pr:merge'],
    ['gh pr view 7'],
    ['git status'],
    ['git push'],
  ])('%j goes through without a check', async (command) => {
    const world = await World.create();
    // The pull request of the branch is a draft, which is pushed as it is.
    const { env, calls } = fakePrograms(world, { gh: { prints: 'OPEN true' } });

    expect((await hook(world, command, env)).code).toBe(0);
    expect(calls().filter((call) => call.startsWith('npm'))).toEqual([]);
  });

  test('scenario 10: a push to a ready pull request runs the release check, and a failure blocks it', async () => {
    const world = await World.create();
    const passing = fakePrograms(world, { gh: { prints: 'OPEN false' } });
    expect((await hook(world, 'git push', passing.env)).code).toBe(0);
    expect(passing.calls().filter((call) => call.startsWith('npm'))).toEqual(['npm run --silent check:release']);

    const failing = fakePrograms(world, { gh: { prints: 'OPEN false' }, npm: { prints: 'It is wrong.', code: 1 } });
    const { code, stderr } = await hook(world, 'git push origin my-release', failing.env);
    expect(code).toBe(2);
    expect(stderr).toContain('It is wrong.');
  });

  test('scenario 10: a new description must be the changelog section', async () => {
    const world = await World.create();
    await world.release();
    const { env } = fakePrograms(world, { gh: { prints: READY } });
    const edit = `gh pr edit 7 --title X --body-file ${world.folder}/body.md`;

    fs.writeFileSync(path.join(world.folder, 'body.md'), 'Old.\n');
    expect((await hook(world, edit, env)).code).toBe(2);

    fs.writeFileSync(path.join(world.folder, 'body.md'), '### Added\n\n- My Release.\n');
    expect((await hook(world, edit, env)).code).toBe(0);
  });

  test('scenario 16: opening a pull request checks its version as a preliminary one', async () => {
    const world = await World.create();
    await world.release();
    const { env, calls } = fakePrograms(world);
    fs.writeFileSync(path.join(world.folder, 'body.md'), '### Added\n\n- My Release.\n');

    const { code } = await hook(world, `gh pr create --draft --body-file ${world.folder}/body.md`, env);

    expect(code).toBe(0);
    expect(calls()).toEqual(['npm run --silent check:release -- --preliminary']);
  });
});

describe('the hook before a commit', SLOW, () => {
  const HOOK = path.join(PROJECT, '.claude/hooks/check-before-commit.sh');
  const CACHED = [
    'npm run --silent lint -- --cache --cache-strategy content --cache-location node_modules/.cache/eslint/',
    'npm run --silent typecheck -- --incremental --tsBuildInfoFile node_modules/.cache/tsc/tsconfig.tsbuildinfo',
    'npm run --silent check:circular',
  ];

  /** Gives the hook a command, as Claude Code does. */
  const hook = (world: World, command: string, env: Record<string, string>): Promise<Result> =>
    execIn(world.branch.root, env)(HOOK, [], {
      input: JSON.stringify({ tool_input: { command }, cwd: world.branch.root }),
    });

  test('a command that is not a commit goes through without a check', async () => {
    const world = await World.create();
    const { env, calls } = fakePrograms(world);

    expect((await hook(world, 'git status && git log -1', env)).code).toBe(0);
    expect(calls()).toEqual([]);
  });

  test('a commit formats the changed files only and runs the cached checks', async () => {
    const world = await World.create();
    world.branch.write('src/staged.ts', 'staged\n');
    await world.branch.git('add', 'src/staged.ts');
    world.branch.write('src/new.ts', 'new\n');
    world.branch.write('build/other.ts', 'other\n');
    const { env, calls } = fakePrograms(world);

    expect((await hook(world, 'git add -A && git commit -m Mine', env)).code).toBe(0);

    expect(calls()[0]).toBe('npx --no-install prettier --write --log-level warn -- src/new.ts src/staged.ts');
    expect(calls().slice(1).sort()).toEqual([...CACHED].sort());
  });

  /** Puts a prettier in front of the fake `npx` that adds a line to each file it is given. */
  const formatting = (world: World, env: Record<string, string>) => {
    const script =
      '#!/bin/bash\nwhile [ "$1" != -- ]; do shift; done; shift\nfor f in "$@"; do echo formatted >> "$f"; done\n';
    fs.writeFileSync(path.join(world.folder, 'bin/npx'), script, { mode: 0o755 });
    return env;
  };

  test('a staged file is staged again after it is formatted, a path with a space too', async () => {
    const world = await World.create();
    world.branch.write('src/with space.ts', 'staged\n');
    await world.branch.git('add', 'src/with space.ts');
    const env = formatting(world, fakePrograms(world).env);

    expect((await hook(world, 'git commit -m Mine', env)).code).toBe(0);

    expect(await world.branch.git('diff', '--name-only')).toBe('');
    expect(await world.branch.git('show', ':src/with space.ts')).toBe('staged\nformatted');
  });

  test('a file staged in part is not formatted, and its unstaged part stays unstaged', async () => {
    const world = await World.create();
    world.branch.write('src/part.ts', 'staged\n');
    await world.branch.git('add', 'src/part.ts');
    world.branch.write('src/part.ts', 'staged\nnot staged\n');
    const env = formatting(world, fakePrograms(world).env);

    const { code, stdout } = await hook(world, 'git commit -m Mine', env);

    expect(code).toBe(0);
    expect(stdout).toContain('src/part.ts');
    expect(await world.branch.git('show', ':src/part.ts')).toBe('staged');
    expect(world.branch.read('src/part.ts')).toBe('staged\nnot staged\n');
  });

  test('a check that fails blocks the commit and is named', async () => {
    const world = await World.create();
    const { env } = fakePrograms(world, { npm: { prints: 'It is wrong.', code: 1 } });

    const { code, stderr } = await hook(world, 'git commit -m Mine', env);

    expect(code).toBe(2);
    expect(stderr).toContain('lint typecheck check:circular failed');
    expect(stderr).toContain('It is wrong.');
  });
});
