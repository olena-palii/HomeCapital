import { afterAll, describe, expect, test } from 'vitest';
import { syncMain } from '../../../scripts/release-flow/sync';
import { MIGRATIONS, removeWorlds, schema, SLOW, table, TODAY, VERSIONS, view, World, type Checkout } from './world';

afterAll(removeWorlds);

const MINE = schema({ tables: `${table('mine')}\n\n\n` });
const THEIRS = schema({ columns: 'extra: text(),' });

const anotherPackage = (lock: string) => lock.replace('"a": "1.0.0"', '"a": "1.0.0", "b": "1.0.0"');

describe('sync:main', SLOW, () => {
  test('scenario 1: changes nothing when main is in and all is right', async () => {
    const world = await World.create();
    await world.release();
    const before = await world.branch.state();

    expect(await syncMain(world.context())).toMatchObject({ changed: false });
    expect(await world.branch.state()).toBe(before);
  });

  test.each([
    ['0.84.1', '0.84.1', '0.84.2'],
    ['0.84.2', '0.84.1', '0.84.2'],
    ['0.85.0', '0.84.1', '0.85.0'],
    ['0.85.0', '0.85.0', '0.86.0'],
    ['0.84.1', '0.85.0', '0.85.1'],
    ['1.0.0', '0.85.0', '1.0.0'],
  ])('%s on a main that went to %s becomes %s', async (version, main, next) => {
    const world = await World.create();
    await world.release(version);
    const head = await world.branch.git('rev-parse', 'HEAD');
    const landed = await world.land(main, (other) => other.write('src/theirs.ts', 'theirs\n'));

    expect(await syncMain(world.context())).toMatchObject({ changed: true });

    expect(world.branch.versions()).toEqual([next, next, next]);
    expect(world.branch.releases()).toEqual([
      `${next} - ${TODAY} - My Release`,
      `${main} - 2026-12-11 - Release ${main}`,
      '0.84.0 - 2026-12-11 - Built-in Rules',
      '0.83.0 - 2026-12-11 - Bank Dates',
    ]);
    expect(world.branch.read('src/theirs.ts') + world.branch.read('src/mine.ts')).toBe('theirs\nmine\n');
    expect(await world.branch.git('log', '-1', '--format=%P')).toBe(`${head} ${landed}`);
    expect(await world.branch.git('status', '--porcelain')).toBe('');
  });

  test('a branch made the old way gets the next version even when main did not change', async () => {
    const world = await World.create();
    await world.release('0.84.2');

    await syncMain(world.context());

    expect(world.branch.versions()).toEqual(['0.84.1', '0.84.1', '0.84.1']);
    expect(world.branch.releases()[0]).toBe(`0.84.1 - ${TODAY} - My Release`);
    expect(await syncMain(world.context())).toMatchObject({ changed: false });
  });

  test('a branch in work without a version gets main and stays without one', async () => {
    const world = await World.create();
    world.branch.write('src/mine.ts', 'mine\n');
    world.branch.addSection('## [Unreleased]\n\n### Added\n\n- Mine.\n');
    await world.branch.commit('In work');
    await world.land('0.84.1');

    await syncMain(world.context());

    expect(world.branch.versions()).toEqual(['0.84.1', '0.84.1', '0.84.1']);
    expect(world.branch.read('CHANGELOG.md')).toContain('- Mine.\n\n## [0.84.1]');
  });

  test('a fix of an old changelog section and a new dependency of the branch are kept', async () => {
    const world = await World.create();
    await world.release();
    for (const file of ['package.json', 'package-lock.json']) {
      world.branch.write(file, anotherPackage(world.branch.read(file)));
    }
    world.branch.write('CHANGELOG.md', world.branch.read('CHANGELOG.md').replace('- Bank Dates.', '- Dates of banks.'));
    await world.branch.commit('More');
    await world.land('0.85.0');

    await syncMain(world.context());

    expect(world.branch.versions()[0]).toBe('0.85.1');
    expect(world.branch.read('package.json')).toContain('"b": "1.0.0"');
    expect(world.branch.read('CHANGELOG.md')).toContain('- Dates of banks.');
  });

  test('scenario 7: a conflict in another file stops, lists the files, and leaves the branch as it was', async () => {
    const world = await World.create();
    await world.release();
    world.branch.write('src/app.ts', 'one\nmine\nthree\n');
    await world.branch.commit('Mine');
    const before = await world.branch.state();
    await world.land('0.85.0', (other) => other.write('src/app.ts', 'one\ntheirs\nthree\n'));

    const message = await world.stopOf(syncMain(world.context()));

    expect(message).toContain('src/app.ts');
    expect(message).not.toContain('CHANGELOG.md');
    expect(await world.branch.state()).toBe(before);
  });

  test('scenario 7: two changes of one dependency are a conflict too', async () => {
    const world = await World.create();
    await world.release();
    const bump = (text: string, version: string) => text.replace('"a": "1.0.0"', `"a": "${version}"`);
    world.branch.write('package.json', bump(world.branch.read('package.json'), '2.0.0'));
    await world.branch.commit('Bump');
    const before = await world.branch.state();
    await world.land('0.85.0', (other) => other.write('package.json', bump(other.read('package.json'), '3.0.0')));

    expect(await world.stopOf(syncMain(world.context()))).toContain('package.json');
    expect(await world.branch.state()).toBe(before);
  });

  test('scenario 12: uncommitted changes stop it before anything else', async () => {
    const world = await World.create();
    await world.release();
    world.branch.write('src/new.ts', 'new\n');

    expect(await world.stopOf(syncMain(world.context()))).toContain('src/new.ts');
    expect(world.calls.filter((call) => call.startsWith('git fetch'))).toEqual([]);
  });

  test('a version below the one of main stops it: the kind of change is not known', async () => {
    const world = await World.create();
    await world.release('0.83.5');

    expect(await world.stopOf(syncMain(world.context()))).toContain('0.83.5');
  });

  test('it does not run on main', async () => {
    const world = await World.create();

    expect(await world.stopOf(syncMain(world.context(world.checkout)))).toContain('this is main');
  });
});

describe('sync:main with a migration', SLOW, () => {
  async function releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber(
    mine = MINE,
    theirs = THEIRS,
    handEdits = '',
    [ours, mains]: readonly string[] = VERSIONS[1],
  ): Promise<{ world: World; sql: string }> {
    const world = await World.create();
    await world.branch.migrate('mine', mine, handEdits);
    await world.release(ours);
    const sql = world.branch.read(`${MIGRATIONS}/0001_mine.sql`);
    await world.land(mains, (other) => other.migrate('theirs', theirs));
    return { world, sql };
  }

  test('scenario 2: a migration on a main without a new one keeps its number', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.85.0');
    const journal = world.branch.journal();
    await world.land('0.84.1');

    await syncMain(world.context());

    expect(world.branch.migrationFiles()).toEqual(['0000_first.sql', '0001_mine.sql']);
    expect(world.branch.journal()).toEqual(journal);
    expect(world.calls.filter((call) => call.startsWith('drizzle-kit'))).toEqual([]);
  });

  test.each(VERSIONS)('scenario 5a: our migration gets the next number, %s on %s', async (ours, mains, next) => {
    const { world, sql } = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber(MINE, THEIRS, '', [ours, mains]);

    await syncMain(world.context());

    expect(world.branch.migrationFiles()).toEqual(['0000_first.sql', '0001_theirs.sql', '0002_mine.sql']);
    expect(world.branch.read(`${MIGRATIONS}/0002_mine.sql`)).toBe(sql);
    const journal = world.branch.journal();
    expect(journal.map(({ idx, tag }) => [idx, tag])).toEqual([
      [0, '0000_first'],
      [1, '0001_theirs'],
      [2, '0002_mine'],
    ]);
    expect(journal[2].when).toBeGreaterThan(journal[1].when);
    const snapshot = (n: number) =>
      JSON.parse(world.branch.read(`${MIGRATIONS}/meta/000${n}_snapshot.json`)) as {
        id: string;
        prevId: string;
        tables: Record<string, { columns: object }>;
      };
    expect(snapshot(2).prevId).toBe(snapshot(1).id);
    expect(Object.keys(snapshot(2).tables).sort()).toEqual(['mine', 'notes']);
    expect(Object.keys(snapshot(2).tables.notes.columns)).toContain('extra');
    for (const file of ['0001_theirs.sql', 'meta/0001_snapshot.json']) {
      const path = `${MIGRATIONS}/${file}`;
      expect(world.branch.read(path).trim()).toBe(await world.onRemote('main', path));
    }
    expect(world.branch.versions()).toEqual([next, next, next]);
  });

  test('scenario 5a: both migrations have the same name', async () => {
    const world = await World.create();
    await world.branch.migrate('same', MINE);
    await world.release('0.84.1');
    const sql = world.branch.read(`${MIGRATIONS}/0001_same.sql`);
    await world.land('0.85.0', (other) => other.migrate('same', THEIRS));

    await syncMain(world.context());

    expect(world.branch.migrationFiles()).toEqual(['0000_first.sql', '0001_same.sql', '0002_same.sql']);
    expect(world.branch.read(`${MIGRATIONS}/0002_same.sql`)).toBe(sql);
    expect(world.branch.read(`${MIGRATIONS}/0001_same.sql`)).toContain('extra');
  });

  test('scenario 5a: the date of the last migration of main is in the future', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.84.1');
    const future = Date.now() + 1_000_000_000;
    await world.land('0.85.0', async (other) => {
      await other.migrate('theirs', THEIRS);
      const journal = `${MIGRATIONS}/meta/_journal.json`;
      other.write(journal, other.read(journal).replace(`${other.journal()[1].when}`, `${future}`));
    });

    await syncMain(world.context());

    expect(
      world.branch
        .journal()
        .map(({ when }) => when)
        .slice(1),
    ).toEqual([future, future + 1]);
  });

  test.each(VERSIONS)(
    'scenario 5b: our SQL keeps its hand edits under the new number, %s on %s',
    async (ours, mains) => {
      const edits = '\n--> statement-breakpoint\nINSERT INTO `mine` VALUES (1);\n';
      const { world, sql } = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber(MINE, THEIRS, edits, [
        ours,
        mains,
      ]);

      await syncMain(world.context());

      expect(sql.endsWith(edits)).toBe(true);
      expect(world.branch.read(`${MIGRATIONS}/0002_mine.sql`)).toBe(sql);
      expect(world.branch.journal()).toHaveLength(3);
    },
  );

  test('scenario 5b: a migration written only by hand is kept', async () => {
    const world = await World.create();
    const context = world.context();
    await context.exec('node_modules/.bin/drizzle-kit', ['generate', '--custom', '--name', 'mine']);
    world.branch.write(`${MIGRATIONS}/0001_mine.sql`, "UPDATE notes SET name = '';\n");
    await world.release('0.84.1');
    await world.land('0.85.0', (other) => other.migrate('theirs', THEIRS));

    await syncMain(context);

    expect(world.branch.read(`${MIGRATIONS}/0002_mine.sql`)).toBe("UPDATE notes SET name = '';\n");
    expect(world.branch.journal().map(({ tag }) => tag)).toEqual(['0000_first', '0001_theirs', '0002_mine']);
  });

  test.each(VERSIONS)(
    'scenario 5c: both changed one view, so it stops with the difference, %s on %s',
    async (ours, mains) => {
      const { world } = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber(
        schema({ view: view('id', 'id > 0') }),
        schema({ view: view('id + 0 as id') }),
        '\n--> statement-breakpoint\nINSERT INTO `notes` VALUES (1);',
        [ours, mains],
      );
      const before = await world.branch.state();

      const message = await world.stopOf(syncMain(world.context()));

      expect(message).toContain('0001_mine');
      expect(message).toMatch(/^-.*CREATE VIEW `notes_list` AS select id$/m);
      expect(message).toMatch(/^\+.*CREATE VIEW `notes_list` AS select id \+ 0 as id$/m);
      expect(await world.branch.state()).toBe(before);
    },
  );

  test('scenario 5c: a question of drizzle-kit about a rename stops it and leaves the branch as it was', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    world.branch.write('electron/db/schema/index.ts', MINE.replace('name: text()', 'title: text()'));
    await world.release('0.84.1');
    const before = await world.branch.state();
    await world.land('0.85.0', (other) => other.migrate('theirs', schema({ view: view('id', 'id > 0') })));

    expect(await world.stopOf(syncMain(world.context()))).toContain('rename');
    expect(await world.branch.state()).toBe(before);
  });

  test.each([
    [
      'electron/db/schema/index.ts',
      (text: string, side: string) => text.replace('name: text(),', `name: text(), // ${side}`),
    ],
    [
      'drizzle.config.ts',
      (text: string, side: string) => text.replace("dialect: 'sqlite',", `dialect: 'sqlite', // ${side}`),
    ],
    ['tsconfig.json', (_: string, side: string) => `{ "include": ["${side}"] }\n`],
  ])('scenario 7: a conflict in %s, which drizzle-kit reads, stops before it runs', async (file, change) => {
    const world = await World.create();
    const edit = (at: Checkout, side: string) => at.write(file, change(at.exists(file) ? at.read(file) : '', side));
    await world.branch.migrate('mine', MINE);
    edit(world.branch, 'mine');
    await world.release('0.84.1');
    const before = await world.branch.state();
    await world.land('0.85.0', async (other) => {
      await other.migrate('theirs', THEIRS);
      edit(other, 'theirs');
    });

    const message = await world.stopOf(syncMain(world.context()));

    expect(message).toContain(`as it was:\n  ${file}\n`);
    expect(world.calls.filter((call) => call.startsWith('drizzle-kit'))).toEqual([]);
    expect(await world.branch.state()).toBe(before);
  });

  test('scenario 14: two new migrations stop it', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.branch.migrate('more', `${MINE}${table('more')}`);
    await world.release('0.85.0');

    expect(await world.stopOf(syncMain(world.context()))).toContain('2 new migrations (0001_mine, 0002_more)');
  });

  test.each([
    ['changed', (world: World) => Promise.resolve(world.branch.write(`${MIGRATIONS}/0000_first.sql`, 'SELECT 1;'))],
    ['deleted', (world: World) => world.branch.git('rm', '-q', `${MIGRATIONS}/0000_first.sql`)],
  ])('scenario 15: a migration of main that was %s stops it', async (_, change) => {
    const world = await World.create();
    await change(world);
    await world.release();

    expect(await world.stopOf(syncMain(world.context()))).toContain('changed or deleted: 0000_first.sql');
  });

  test.each([
    ['the merge', 'git merge-tree'],
    ['drizzle-kit', 'drizzle-kit generate'],
    ['the commit', 'git commit-tree'],
    ['the move of the branch', 'git merge --ff-only'],
  ])('scenario 17: a failure in %s leaves the branch as it was', async (_, step) => {
    const { world } = await releaseWithAMigrationOnAMainThatGotOneOfTheSameNumber();
    const before = await world.branch.state();
    world.before.set(step, () => 'disk full');

    await expect(syncMain(world.context())).rejects.toThrow('disk full');

    expect(await world.branch.state()).toBe(before);
  });

  test('scenario 17: new packages that cannot be installed leave the branch as it was', async () => {
    const world = await World.create();
    await world.release();
    const before = await world.branch.state();
    await world.land('0.85.0', (other) =>
      other.write('package-lock.json', anotherPackage(other.read('package-lock.json'))),
    );
    world.before.set('npm ci', () => 'no network');

    expect(await world.stopOf(syncMain(world.context()))).toContain('no network');
    expect(await world.branch.state()).toBe(before);
  });

  test('the packages are installed only when main changed them', async () => {
    const world = await World.create();
    await world.release();
    await world.land('0.85.0');
    await syncMain(world.context());
    expect(world.checks).toEqual([]);

    await world.land('0.85.1', (other) =>
      other.write('package-lock.json', anotherPackage(other.read('package-lock.json'))),
    );
    await syncMain(world.context());
    expect(world.checks).toEqual(['npm ci']);
  });
});
