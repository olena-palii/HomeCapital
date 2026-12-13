import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { reasonOf, Stop, type Context } from './context';
import { fileAt, git, migrationsAt } from './git';
import { MIGRATIONS_FOLDER, migrationNumber } from './migrations';
import { inTemporaryFolder } from './temporary';

/** Where a development run from a worktree keeps its data (`electron/main.ts`). */
const DATA_FOLDER = '.dev-data';
/** The database, and the files SQLite keeps its last writes in. */
const DATABASE_FILES = ['data.db', 'data.db-wal', 'data.db-shm'];

/** A migration as a database records it: its date and the hash of its SQL. */
type Ran = { when: number; hash: string };

/** A database of the worktree that ran another version of our migration, and where it goes. */
export type StaleDatabase = { folder: string; aside: string };

/**
 * Every version our migration had on the branch before, and the one it has now.
 * @param main - the commit of main; its migrations are not ours.
 * @param head - the commit of the branch.
 */
async function versionsOfOurs(ctx: Context, main: string, head: string): Promise<{ old: Ran[]; now: Ran[] }> {
  const mains = new Set((await migrationsAt(ctx, main)).journal.map(({ when }) => when));
  const ours = async (commit: string): Promise<Ran[]> => {
    const own = (await migrationsAt(ctx, commit)).journal.filter(({ when }) => !mains.has(when));
    return Promise.all(
      own.map(async ({ when, tag }) => {
        const sql = await fileAt(ctx, commit, `${MIGRATIONS_FOLDER}/${tag}.sql`);
        return { when, hash: createHash('sha256').update(sql).digest('hex') };
      }),
    );
  };
  // The full history: a merge that took the folder of main would hide the commits of the branch before it.
  const log = await git(ctx, ['log', '--full-history', '--format=%H', `${main}..${head}`, '--', MIGRATIONS_FOLDER]);
  const now = await ours(head);
  const earlier = (await Promise.all(log.split('\n').filter(Boolean).map(ours))).flat();
  return { old: earlier.filter((ran) => !now.some((same) => same.when === ran.when && same.hash === ran.hash)), now };
}

/**
 * The migrations a database recorded. It is read from a copy, so the files of the app stay as they are, also when
 * the app has them open.
 */
function recorded(folder: string): Promise<Ran[]> {
  return inTemporaryFolder(async (copy) => {
    for (const file of DATABASE_FILES.slice(0, 2)) {
      await fs.copyFile(path.join(folder, file), path.join(copy, file)).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== 'ENOENT') throw err;
      });
    }
    const database = new DatabaseSync(path.join(copy, DATABASE_FILES[0]));
    try {
      const table = database.prepare("SELECT 1 FROM sqlite_master WHERE name = '__drizzle_migrations'").get();
      if (!table) return [];
      return database.prepare('SELECT created_at AS "when", hash FROM __drizzle_migrations').all() as Ran[];
    } finally {
      database.close();
    }
  });
}

/** Whether something is there and is a folder or a file itself, not a link to one somewhere else. */
function isThere(file: string, kind: 'isFile' | 'isDirectory'): Promise<boolean> {
  return fs.lstat(file).then(
    (stat) => stat[kind](),
    () => false,
  );
}

/**
 * Finds the database of the worktree when it ran a version of our migration the branch does not have any more: the
 * app cannot open it then.
 *
 * Only `.dev-data` of a worktree is looked at. The main checkout uses the real database of the user, which is never
 * read here; for it, only a warning is shown.
 * @param main - the commit of main.
 * @param head - the commit the branch has, or is about to get.
 * @returns null when there is nothing to move.
 */
export async function staleDatabase(ctx: Context, main: string, head: string): Promise<StaleDatabase | null> {
  const { old, now } = await versionsOfOurs(ctx, main, head);
  if (old.length === 0) return null;
  if (!(await isThere(path.join(ctx.root, '.git'), 'isFile'))) {
    ctx.log(
      'This is the main checkout, where the app uses its real database. If it ran the migration of this branch as it ' +
        'was before, this version cannot open it: restore a snapshot from before it. The database was not touched.',
    );
    return null;
  }

  const folder = path.join(ctx.root, DATA_FOLDER);
  if (!(await isThere(folder, 'isDirectory')) || !(await isThere(path.join(folder, DATABASE_FILES[0]), 'isFile'))) {
    return null;
  }
  const dates = new Set([...old, ...now].map(({ when }) => when));
  const isStale = (ran: Ran) =>
    dates.has(ran.when) && !now.some((ours) => ours.when === ran.when && ours.hash === ran.hash);
  if (!(await recorded(folder)).some(isStale)) return null;

  const { journal } = await migrationsAt(ctx, head);
  const name = `before-${migrationNumber(journal[journal.length - 1].idx)}`;
  let aside = path.join(folder, name);
  for (let n = 2; await isThere(aside, 'isDirectory'); n += 1) aside = path.join(folder, `${name}-${n}`);
  return { folder, aside };
}

/** Stops when a program has the database open: a file moved from under it would lose its last writes. */
export async function requireClosed(ctx: Context, { folder }: StaleDatabase): Promise<void> {
  const files = DATABASE_FILES.map((file) => path.join(folder, file));
  const there = await Promise.all(files.map((file) => isThere(file, 'isFile')));
  // lsof prints the processes that have one of the files open, and ends with 1 when there are none.
  const { code, stdout, output } = await ctx.exec('lsof', ['-w', '-t', '--', ...files.filter((_, i) => there[i])]);
  if (code === 1 && !output.trim()) return;
  if (!stdout.trim()) throw new Error(`lsof could not say whether the app is open: ${reasonOf({ code, output })}`);
  throw new Stop(
    'The app of this worktree is open, and its database ran the migration of this branch as it was before, so the ' +
      'database has to be moved aside. Close it and run this again; the branch was left as it was.',
  );
}

/** Moves the database aside, so the app makes a clean one at its next start. A failure puts every file back. */
export async function moveAside(ctx: Context, { folder, aside }: StaleDatabase): Promise<void> {
  await fs.mkdir(aside);
  const moved: string[] = [];
  try {
    for (const file of DATABASE_FILES) {
      if (!(await isThere(path.join(folder, file), 'isFile'))) continue;
      await fs.rename(path.join(folder, file), path.join(aside, file));
      moved.push(file);
    }
  } catch (err) {
    for (const file of moved) await fs.rename(path.join(aside, file), path.join(folder, file));
    await fs.rmdir(aside);
    throw err;
  }
  ctx.log(
    `The database of this worktree ran the migration as it was before. It is in ${path.relative(ctx.root, aside)} now, ` +
      'and the app makes a clean one at its next start.',
  );
}
