import { afterAll, describe, expect, test } from 'vitest';
import { checkRelease } from '../../../scripts/release-flow/check';
import { syncMain } from '../../../scripts/release-flow/sync';
import { MIGRATIONS, removeWorlds, schema, section, SLOW, table, World } from './world';

afterAll(removeWorlds);

const MINE = schema({ tables: `${table('mine')}\n\n\n` });

describe('check:release', SLOW, () => {
  test('scenario 1: a release without a migration is right, and nothing changes', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    const before = await world.branch.state();

    await checkRelease(world.context());

    expect(world.output.join('\n')).toContain('0.84.1');
    expect(await world.branch.state()).toBe(before);
    expect(world.calls.filter((call) => call.startsWith('drizzle-kit'))).toEqual([]);
  });

  test('scenario 2: a release with a migration is right', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.85.0');

    await checkRelease(world.context());

    expect(world.calls.filter((call) => call.startsWith('drizzle-kit'))).toHaveLength(1);
  });

  test('scenario 2: a schema changed without a migration is found', async () => {
    const world = await World.create();
    world.branch.write('electron/db/schema/index.ts', MINE);
    await world.release('0.85.0');

    const message = await world.stopOf(checkRelease(world.context()));

    expect(message).toContain('CREATE TABLE `mine`');
    expect(message).toContain('db:generate');
  });

  test('scenario 2: a column renamed without a migration is found', async () => {
    const world = await World.create();
    world.branch.write('electron/db/schema/index.ts', schema().replace('name: text()', 'title: text()'));
    await world.release('0.85.0');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('db:generate');
  });

  test('scenario 2: a date and a snapshot that do not follow main are found', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    const [first, mine] = world.branch.journal();
    const journal = `${MIGRATIONS}/meta/_journal.json`;
    world.branch.write(journal, world.branch.read(journal).replace(`${mine.when}`, `${first.when - 1}`));
    const snapshot = `${MIGRATIONS}/meta/0001_snapshot.json`;
    world.branch.write(snapshot, world.branch.read(snapshot).replace(/"prevId": "[^"]*"/, '"prevId": "other"'));
    await world.release('0.85.0');

    const message = await world.stopOf(checkRelease(world.context()));

    expect(message).toContain('not later than');
    expect(message).toContain('snapshot of 0001_mine');
  });

  test('scenario 3: a version that was not set is named', async () => {
    const world = await World.create();
    world.branch.write('src/mine.ts', 'mine\n');
    await world.branch.commit('Mine');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('The version is not set: 0.84.0');
  });

  test('scenario 4: a missing section is named with its version', async () => {
    const world = await World.create();
    world.branch.setVersion('0.84.1');
    await world.branch.commit('Mine');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('CHANGELOG.md has no section of 0.84.1');
  });

  test('a lock file with another version is found', async () => {
    const world = await World.create();
    await world.release();
    world.branch.write('package-lock.json', world.branch.read('package-lock.json').split('0.84.1').join('0.84.0'));
    await world.branch.commit('Lock');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('package-lock.json');
  });

  test('scenario 10: a title and a description that are not those of the changelog are refused', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr({ title: 'Old', body: '### Added\n\n- Old.' });

    const message = await world.stopOf(checkRelease(world.context()));

    expect(message).toContain("The title of pull request #7 is 'Old', not 'My Release'");
    expect(message).toContain('The description of pull request #7 is not the changelog section of 0.84.1');
  });

  test('a description edited on the website, with other line ends, is the same', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr({ body: '### Added\r\n\r\n- My Release.\r\n' });

    await expect(checkRelease(world.context())).resolves.toBeUndefined();
  });

  test('scenario 12: uncommitted changes stop it', async () => {
    const world = await World.create();
    await world.release();
    world.branch.write('src/new.ts', 'new\n');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('src/new.ts');
  });

  test('scenario 13: a release of docs only needs a version and a section too', async () => {
    const world = await World.create();
    world.branch.write('docs/more.md', 'More.\n');
    await world.branch.commit('Docs');
    expect(await world.stopOf(checkRelease(world.context()))).toContain('The version is not set');

    world.branch.setVersion('0.84.1');
    await world.branch.commit('Version');
    expect(await world.stopOf(checkRelease(world.context()))).toContain('no section of 0.84.1');

    world.branch.addSection(section('0.84.1', 'Docs'));
    await world.branch.commit('Section');
    await expect(checkRelease(world.context())).resolves.toBeUndefined();
  });

  test('scenario 14: two new migrations are refused', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.branch.migrate('more', `${MINE}${table('more')}`);
    await world.release('0.85.0');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('2 new migrations');
  });

  test('scenario 15: a migration of main that was changed is refused', async () => {
    const world = await World.create();
    world.branch.write(`${MIGRATIONS}/0000_first.sql`, 'SELECT 1;');
    await world.release();

    expect(await world.stopOf(checkRelease(world.context()))).toContain('were changed or deleted: 0000_first.sql');
  });

  test('a main that moved is named with the command that brings it in', async () => {
    const world = await World.create();
    await world.release();
    await world.land('0.84.1');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('npm run sync:main');

    await syncMain(world.context());
    await expect(checkRelease(world.context())).resolves.toBeUndefined();
  });

  test('a version further than the next one is refused', async () => {
    const world = await World.create();
    await world.release('0.84.2');

    expect(await world.stopOf(checkRelease(world.context()))).toContain('must be one of 0.84.1, 0.85.0, 1.0.0');
  });

  test('scenario 16: a preliminary version is compared with no other pull request', async () => {
    const world = await World.create();
    // 0.84.1 and 0.84.2 are in other open pull requests, and main got a release since the branch was made.
    await world.release('0.84.3');
    await world.land('0.84.1');

    await checkRelease(world.context(), { preliminary: true });

    expect(world.calls.filter((call) => call.startsWith('gh'))).toEqual([]);
  });

  test('scenario 16: a preliminary release still needs a version', async () => {
    const world = await World.create();
    world.branch.write('src/mine.ts', 'mine\n');
    await world.branch.commit('Mine');

    expect(await world.stopOf(checkRelease(world.context(), { preliminary: true }))).toContain(
      'The version is not set',
    );
  });
});

describe('check:release in the Quality gate', SLOW, () => {
  test('scenario 11: a release on top of main passes with the last commit only', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.85.0');
    await world.openPr();

    await expect(
      checkRelease(world.context(await world.gateCheckout()), { pr: 7, gate: true }),
    ).resolves.toBeUndefined();
  });

  test('scenario 11: a version main has already does not pass', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr();
    const gate = await world.gateCheckout();
    await world.land('0.84.1');

    expect(await world.stopOf(checkRelease(world.context(gate), { pr: 7, gate: true }))).toContain(
      '0.84.1 is the version of main',
    );
  });

  test('scenario 11: a wrong version does not pass', async () => {
    const world = await World.create();
    await world.release('0.84.2');
    await world.openPr();

    expect(
      await world.stopOf(checkRelease(world.context(await world.gateCheckout()), { pr: 7, gate: true })),
    ).toContain('0.84.2');
  });

  test('scenario 11: a stale migration does not pass', async () => {
    const world = await World.create();
    await world.branch.migrate('mine', MINE);
    await world.release('0.85.0');
    await world.openPr();
    const gate = await world.gateCheckout();
    await world.land('0.84.1', (other) => other.migrate('theirs', schema({ columns: 'extra: text(),' })));

    expect(await world.stopOf(checkRelease(world.context(gate), { pr: 7, gate: true }))).toContain('0001_theirs');
  });

  test('scenario 11: an old description does not pass', async () => {
    const world = await World.create();
    await world.release();
    await world.openPr({ body: 'Old.' });

    expect(
      await world.stopOf(checkRelease(world.context(await world.gateCheckout()), { pr: 7, gate: true })),
    ).toContain('description');
  });
});
