import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { reasonOf, Stop, type Context } from './context';
import { fileAt, git, migrationsAt } from './git';
import { MIGRATIONS_FOLDER, migrationNumber } from './migrations';
import { inTemporaryFolder } from './temporary';

const WORKTREE_RUN_DATA_FOLDER = '.dev-data';
const DATABASE = 'data.db';
const DATABASE_AND_ITS_LAST_WRITES = [DATABASE, 'data.db-wal'];
const DATABASE_FILES = [...DATABASE_AND_ITS_LAST_WRITES, 'data.db-shm'];

type RanAsTheDatabaseRecordsIt = { when: number; hash: string };
type Ran = RanAsTheDatabaseRecordsIt;

export type StaleDatabase = { folder: string; aside: string };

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
  const keepsBranchCommitsBeforeAMergeThatTookTheFolderOfMain = '--full-history';
  const log = await git(ctx, [
    'log',
    keepsBranchCommitsBeforeAMergeThatTookTheFolderOfMain,
    '--format=%H',
    `${main}..${head}`,
    '--',
    MIGRATIONS_FOLDER,
  ]);
  const now = await ours(head);
  const earlier = (await Promise.all(log.split('\n').filter(Boolean).map(ours))).flat();
  return { old: earlier.filter((ran) => !now.some((same) => same.when === ran.when && same.hash === ran.hash)), now };
}

function recordedReadFromACopyEvenWhileTheAppHasItOpen(folder: string): Promise<Ran[]> {
  return inTemporaryFolder(async (copy) => {
    for (const file of DATABASE_AND_ITS_LAST_WRITES) {
      await fs.copyFile(path.join(folder, file), path.join(copy, file)).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== 'ENOENT') throw err;
      });
    }
    const database = new DatabaseSync(path.join(copy, DATABASE));
    try {
      const table = database.prepare("SELECT 1 FROM sqlite_master WHERE name = '__drizzle_migrations'").get();
      if (!table) return [];
      return database.prepare('SELECT created_at AS "when", hash FROM __drizzle_migrations').all() as Ran[];
    } finally {
      database.close();
    }
  });
}

function isThereItselfNotASymlink(file: string, kind: 'isFile' | 'isDirectory'): Promise<boolean> {
  return fs.lstat(file).then(
    (stat) => stat[kind](),
    () => false,
  );
}

export async function staleDatabase(
  ctx: Context,
  main: string,
  headNowOrAboutToBe: string,
): Promise<StaleDatabase | null> {
  const head = headNowOrAboutToBe;
  const { old, now } = await versionsOfOurs(ctx, main, head);
  if (old.length === 0) return null;
  const gitIsAFileOnlyInAWorktree = await isThereItselfNotASymlink(path.join(ctx.root, '.git'), 'isFile');
  if (!gitIsAFileOnlyInAWorktree) {
    ctx.log(
      'This is the main checkout, where the app uses its real database. If it ran the migration of this branch as it ' +
        'was before, this version cannot open it: restore a snapshot from before it. The database was not touched.',
    );
    return null;
  }

  const folder = path.join(ctx.root, WORKTREE_RUN_DATA_FOLDER);
  if (
    !(await isThereItselfNotASymlink(folder, 'isDirectory')) ||
    !(await isThereItselfNotASymlink(path.join(folder, DATABASE), 'isFile'))
  ) {
    return null;
  }
  const dates = new Set([...old, ...now].map(({ when }) => when));
  const isStale = (ran: Ran) =>
    dates.has(ran.when) && !now.some((ours) => ours.when === ran.when && ours.hash === ran.hash);
  if (!(await recordedReadFromACopyEvenWhileTheAppHasItOpen(folder)).some(isStale)) return null;

  const { journal } = await migrationsAt(ctx, head);
  const name = `before-${migrationNumber(journal[journal.length - 1].idx)}`;
  let aside = path.join(folder, name);
  for (let n = 2; await isThereItselfNotASymlink(aside, 'isDirectory'); n += 1)
    aside = path.join(folder, `${name}-${n}`);
  return { folder, aside };
}

const LSOF_FOUND_NO_PROCESS = 1;

export async function requireClosed(ctx: Context, { folder }: StaleDatabase): Promise<void> {
  const files = DATABASE_FILES.map((file) => path.join(folder, file));
  const there = await Promise.all(files.map((file) => isThereItselfNotASymlink(file, 'isFile')));
  const { code, stdout, output } = await ctx.exec('lsof', ['-w', '-t', '--', ...files.filter((_, i) => there[i])]);
  if (code === LSOF_FOUND_NO_PROCESS && !output.trim()) return;
  if (!stdout.trim()) throw new Error(`lsof could not say whether the app is open: ${reasonOf({ code, output })}`);
  throw new Stop(
    'The app of this worktree is open, and its database ran the migration of this branch as it was before, so the ' +
      'database has to be moved aside. Close it and run this again; the branch was left as it was.',
  );
}

export async function moveAside(ctx: Context, { folder, aside }: StaleDatabase): Promise<void> {
  await fs.mkdir(aside);
  const moved: string[] = [];
  try {
    for (const file of DATABASE_FILES) {
      if (!(await isThereItselfNotASymlink(path.join(folder, file), 'isFile'))) continue;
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
