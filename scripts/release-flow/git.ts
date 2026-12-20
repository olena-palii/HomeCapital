import fs from 'node:fs/promises';
import path from 'node:path';
import { failureOf, reasonOf, Stop, type Context, type ExecOptions } from './context';
import { JOURNAL, MIGRATIONS_FOLDER, type JournalEntry, type Migrations } from './migrations';
import { inTemporaryFolder } from './temporary';

export async function git(ctx: Context, args: string[], options?: ExecOptions): Promise<string> {
  const result = await ctx.exec('git', args, options);
  if (result.code !== 0) throw failureOf(ctx.root, 'git', args, result);
  return result.stdout;
}

export async function commitOf(ctx: Context, name: string): Promise<string> {
  return (await git(ctx, ['rev-parse', '--verify', `${name}^{commit}`])).trim();
}

async function isShallowForEveryWorktree(ctx: Context): Promise<boolean> {
  return (await git(ctx, ['rev-parse', '--is-shallow-repository'])).trim() === 'true';
}

const INCOMPLETE =
  "This clone is incomplete: a part of its history that is needed is missing. Run 'git fetch --unshallow', which gets " +
  'the whole history, and run this again. The branch was left as it was.';

export async function commonCommit(ctx: Context, head: string, main: string): Promise<string> {
  const args = ['merge-base', head, main];
  const result = await ctx.exec('git', args);
  const shallow = await isShallowForEveryWorktree(ctx);
  if (result.code !== 0) {
    const saysOnlyThatThereIsNone = result.code === 1 && !result.output.trim();
    if (!saysOnlyThatThereIsNone) throw failureOf(ctx.root, 'git', args, result);
    const missingInACutHistory = shallow;
    throw new Stop(
      missingInACutHistory ? INCOMPLETE : 'The branch and main have no common commit. Make the branch from main again.',
    );
  }
  if (shallow) {
    const file = path.resolve(ctx.root, (await git(ctx, ['rev-parse', '--git-path', 'shallow'])).trim());
    const cut = new Set((await fs.readFile(file, 'utf-8')).split('\n').filter(Boolean));
    const ownCommitsThatTellMigrationsAndAuthors = (await git(ctx, ['rev-list', `${main}..${head}`])).split('\n');
    if (ownCommitsThatTellMigrationsAndAuthors.some((commit) => cut.has(commit))) throw new Stop(INCOMPLETE);
  }
  return result.stdout.trim();
}

export async function isAncestor(ctx: Context, commit: string, of: string): Promise<boolean> {
  const { code } = await ctx.exec('git', ['merge-base', '--is-ancestor', commit, of]);
  const noMayMeanOnlyThatTheWayIsCut = code === 1 && (await isShallowForEveryWorktree(ctx));
  if (noMayMeanOnlyThatTheWayIsCut) await commonCommit(ctx, of, commit);
  return code === 0;
}

export async function fetchMain(ctx: Context, lastCommitOnlyInAThrownAwayGateCheckout = false): Promise<string> {
  const depth = lastCommitOnlyInAThrownAwayGateCheckout ? ['--depth=1'] : [];
  const movedByOtherWorktreesToo = 'refs/remotes/origin/main';
  await git(ctx, ['fetch', '--quiet', ...depth, 'origin', `+refs/heads/main:${movedByOtherWorktreesToo}`]);
  return commitOf(ctx, movedByOtherWorktreesToo);
}

export async function requireClean(ctx: Context): Promise<void> {
  const status = (await git(ctx, ['status', '--porcelain'])).trimEnd();
  if (status)
    throw new Stop(`There are uncommitted changes. Commit them, or remove them, and run it again.\n${status}`);
}

export async function releaseBranch(ctx: Context): Promise<string> {
  const branch = (await git(ctx, ['branch', '--show-current'])).trim();
  if (!branch || branch === 'main') {
    throw new Stop(`Run it on the branch of a release; this is ${branch || 'a commit without a branch'}.`);
  }
  return branch;
}

export function fileAt(ctx: Context, tree: string, file: string): Promise<string> {
  return git(ctx, ['cat-file', 'blob', `${tree}:${file}`]);
}

export async function migrationsAt(ctx: Context, tree: string): Promise<Migrations> {
  const listing = await git(ctx, ['ls-tree', '-r', '-z', tree, '--', `${MIGRATIONS_FOLDER}/`]);
  const files = new Map<string, string>();
  for (const line of listing.split('\0').filter(Boolean)) {
    const [info, file] = line.split('\t');
    const contentHash = info.split(' ')[2];
    files.set(path.posix.relative(MIGRATIONS_FOLDER, file), contentHash);
  }
  if (!files.delete(JOURNAL)) return { journal: [], files };
  const journal = JSON.parse(await fileAt(ctx, tree, `${MIGRATIONS_FOLDER}/${JOURNAL}`)) as { entries: JournalEntry[] };
  return { journal: journal.entries, files };
}

function withIndexOfItsOwn<T>(
  ctx: Context,
  tree: string,
  run: (env: Record<string, string>) => Promise<T>,
): Promise<T> {
  return inTemporaryFolder(async (folder) => {
    const env = { GIT_INDEX_FILE: path.join(folder, 'index') };
    await git(ctx, ['read-tree', tree], { env });
    return run(env);
  });
}

export function treeWith(ctx: Context, tree: string, files: Map<string, string>): Promise<string> {
  return withIndexOfItsOwn(ctx, tree, async (env) => {
    const lines = [...files].map(async ([file, text]) => {
      const hash = (await git(ctx, ['hash-object', '-w', '--stdin'], { input: text })).trim();
      return `100644 ${hash}\t${file}\n`;
    });
    await git(ctx, ['update-index', '--index-info'], { env, input: (await Promise.all(lines)).join('') });
    return (await git(ctx, ['write-tree'], { env })).trim();
  });
}

export function treeWithMigrationsOf(ctx: Context, tree: string, from: string): Promise<string> {
  return withIndexOfItsOwn(ctx, tree, async (env) => {
    const files = await git(ctx, ['ls-files', '-z', '--', MIGRATIONS_FOLDER], { env });
    await git(ctx, ['update-index', '--force-remove', '-z', '--stdin'], { env, input: files });
    await git(ctx, ['read-tree', `--prefix=${MIGRATIONS_FOLDER}/`, `${from}:${MIGRATIONS_FOLDER}`], { env });
    return (await git(ctx, ['write-tree'], { env })).trim();
  });
}

export function writeFiles(ctx: Context, tree: string, paths: string[], folder: string): Promise<void> {
  return withIndexOfItsOwn(ctx, tree, async (env) => {
    const files = await git(ctx, ['ls-files', '-z', '--', ...paths], { env });
    await git(ctx, ['checkout-index', '-z', '--stdin', `--prefix=${folder}/`], { env, input: files });
  });
}

function withTextsInTemporaryFiles<T>(texts: Record<string, string>, run: (paths: string[]) => Promise<T>): Promise<T> {
  return inTemporaryFolder(async (folder) => {
    const files = Object.entries(texts).map(([name, text]) => ({ file: path.join(folder, name), text }));
    await Promise.all(files.map(({ file, text }) => fs.writeFile(file, text)));
    return run(files.map(({ file }) => file));
  });
}

type BothChangedTheSameLines = null;

export async function mergeTexts(
  ctx: Context,
  ours: string,
  base: string,
  theirs: string,
): Promise<string | BothChangedTheSameLines> {
  if (ours === base) return theirs;
  if (theirs === base) return ours;
  return withTextsInTemporaryFiles({ ours, base, theirs }, async (paths) => {
    const { code, stdout, output } = await ctx.exec('git', ['merge-file', '-p', '-q', ...paths]);
    const conflictCount = code;
    if (conflictCount > MOST_CONFLICTS_MERGE_FILE_COUNTS) {
      throw new Error(`git merge-file failed: ${reasonOf({ code, output })}`);
    }
    return conflictCount === 0 ? stdout : null;
  });
}

const MOST_CONFLICTS_MERGE_FILE_COUNTS = 127;

export async function mergeTrees(
  ctx: Context,
  ours: string,
  theirs: string,
): Promise<{ tree: string; conflicts: string[] }> {
  const args = ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', ours, theirs];
  const result = await ctx.exec('git', args);
  const [tree, ...conflicts] = result.stdout.split('\0').filter(Boolean);
  const CONFLICTS = 1;
  const failed = result.code > CONFLICTS || !tree;
  if (failed) throw failureOf(ctx.root, 'git', args, result);
  return { tree, conflicts };
}

export function differenceOf(ctx: Context, before: string, after: string): Promise<string> {
  return withTextsInTemporaryFiles({ before, after }, async (paths) => {
    const { stdout } = await ctx.exec('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', ...paths]);
    return stdout.slice(Math.max(stdout.indexOf('@@'), 0)).trimEnd();
  });
}
