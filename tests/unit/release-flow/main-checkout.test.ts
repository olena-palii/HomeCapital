import fs from 'node:fs';
import promises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { syncMain } from '../../../scripts/release-flow/sync';
import { database, removeWorlds, schema, section, table, World } from './world';

afterAll(removeWorlds);

/**
 * Records every path this process gives to the file system.
 * @returns the paths, and what ends the recording.
 */
function watchFiles(): { paths: Set<string>; stop: () => void } {
  const paths = new Set<string>();
  const restore = [fs, promises].map((module) => {
    const watched = module as unknown as Record<string, unknown>;
    const real = Object.fromEntries(
      Object.entries(watched).filter(([name, run]) => typeof run === 'function' && /^[a-z]/.test(name)),
    );
    for (const [name, run] of Object.entries(real)) {
      watched[name] = function (this: unknown, ...args: unknown[]) {
        for (const arg of args.slice(0, 2)) if (typeof arg === 'string' && path.isAbsolute(arg)) paths.add(arg);
        return (run as (...args: unknown[]) => unknown).apply(this, args);
      };
    }
    return () => Object.assign(watched, real);
  });
  return { paths, stop: () => restore.forEach((run) => run()) };
}

// In a file of its own: what it records is every path of the process.
test(
  'scenario 21: from the main checkout, the database of the system is never read, moved, or opened',
  { timeout: 60_000 },
  async () => {
    const world = await World.create();
    await world.checkout.git('switch', '-qc', 'from-checkout');
    await world.checkout.migrate('mine', schema({ tables: `${table('mine')}\n\n\n` }));
    world.checkout.setVersion('0.84.1');
    world.checkout.addSection(section('0.84.1', 'My Release'));
    await world.checkout.commit('My Release');
    await world.land('0.85.0', (other) => other.migrate('theirs', schema({ columns: 'extra: text(),' })));

    const folders = [
      path.join(world.folder, 'home/Library/Application Support/grand-capital'),
      path.join(world.checkout.root, '.dev-data'),
    ];
    for (const folder of folders) database(world.checkout, folder);
    const stats = () =>
      folders.flatMap((folder) =>
        fs.readdirSync(folder).map((file) => {
          const { atimeMs, mtimeMs, ino } = fs.statSync(path.join(folder, file));
          return [file, atimeMs, mtimeMs, ino];
        }),
      );
    const before = stats();

    const ran: string[] = [];
    const context = world.context(world.checkout);
    const { exec } = context;
    context.exec = (command, args, options) => {
      ran.push(command, ...args, options?.cwd ?? context.root);
      return exec(command, args, options);
    };
    const { paths, stop } = watchFiles();
    await syncMain(context).finally(stop);

    expect(world.output.join('\n')).toContain('main checkout');
    expect(world.checkout.migrationFiles()).toContain('0002_mine.sql');
    expect(stats()).toEqual(before);

    const touched = [...paths, ...ran];
    expect(touched.filter((file) => /\.dev-data|Application Support|data\.db|lsof/.test(file))).toEqual([]);
    const temporary = [os.tmpdir(), fs.realpathSync(os.tmpdir())];
    const absolute = touched.filter((file) => path.isAbsolute(file));
    expect(absolute.length).toBeGreaterThan(0);
    expect(absolute.filter((file) => !temporary.some((folder) => file.startsWith(folder)))).toEqual([]);
  },
);
