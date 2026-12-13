import fs from 'node:fs/promises';
import path from 'node:path';
import { failureOf, reasonOf, Stop, type Context, type ExecOptions } from './context';
import { JOURNAL, MIGRATIONS_FOLDER, type JournalEntry, type Migrations } from './migrations';
import { inTemporaryFolder } from './temporary';

/**
 * Runs git in the checkout.
 * @returns what it printed, as it is; throws when git fails.
 */
export async function git(ctx: Context, args: string[], options?: ExecOptions): Promise<string> {
  const result = await ctx.exec('git', args, options);
  if (result.code !== 0) throw failureOf(ctx.root, 'git', args, result);
  return result.stdout;
}

/** The commit a name stands for. */
export async function commitOf(ctx: Context, name: string): Promise<string> {
  return (await git(ctx, ['rev-parse', '--verify', `${name}^{commit}`])).trim();
}

/** Whether the history of this clone is cut somewhere. Other worktrees of the repository share the cut. */
async function isShallow(ctx: Context): Promise<boolean> {
  return (await git(ctx, ['rev-parse', '--is-shallow-repository'])).trim() === 'true';
}

const INCOMPLETE =
  "This clone is incomplete: a part of its history that is needed is missing. Run 'git fetch --unshallow', which gets " +
  'the whole history, and run this again. The branch was left as it was.';

/**
 * The last commit a branch and main share. In a clone whose history is cut it may be missing, and git then says only
 * that there is none; every command that compares the two asks here, so that stops with what to do.
 * @param head - the commit of the branch.
 * @param main - the commit of main; when it is the answer, the branch has main in it.
 */
export async function commonCommit(ctx: Context, head: string, main: string): Promise<string> {
  const args = ['merge-base', head, main];
  const result = await ctx.exec('git', args);
  const shallow = await isShallow(ctx);
  if (result.code !== 0) {
    if (result.code !== 1 || result.output.trim()) throw failureOf(ctx.root, 'git', args, result);
    throw new Stop(
      shallow ? INCOMPLETE : 'The branch and main have no common commit. Make the branch from main again.',
    );
  }
  // The commits of the branch tell which migrations it had and who wrote it, so none of them may be cut off.
  if (shallow) {
    const file = path.resolve(ctx.root, (await git(ctx, ['rev-parse', '--git-path', 'shallow'])).trim());
    const cut = new Set((await fs.readFile(file, 'utf-8')).split('\n').filter(Boolean));
    const own = (await git(ctx, ['rev-list', `${main}..${head}`])).split('\n');
    if (own.some((commit) => cut.has(commit))) throw new Stop(INCOMPLETE);
  }
  return result.stdout.trim();
}

/** Whether a commit is in the history of another one; a commit this repository does not have is not. */
export async function isAncestor(ctx: Context, commit: string, of: string): Promise<boolean> {
  const { code } = await ctx.exec('git', ['merge-base', '--is-ancestor', commit, of]);
  // In a clone whose history is cut, "no" may mean only that the way between the two is missing.
  if (code === 1 && (await isShallow(ctx))) await commonCommit(ctx, of, commit);
  return code === 0;
}

/**
 * Gets main as it is on GitHub now.
 * @param lastCommitOnly - for the Quality gate, whose checkout is thrown away. Anywhere else it would cut the history
 *   of the repository, for all of its worktrees.
 * @returns its commit. Use it, not `origin/main`, which other worktrees move too.
 */
export async function fetchMain(ctx: Context, lastCommitOnly = false): Promise<string> {
  const depth = lastCommitOnly ? ['--depth=1'] : [];
  const ref = 'refs/remotes/origin/main';
  await git(ctx, ['fetch', '--quiet', ...depth, 'origin', `+refs/heads/main:${ref}`]);
  return commitOf(ctx, ref);
}

/** Stops when something is not committed, new files included: no check and no release would have it. */
export async function requireClean(ctx: Context): Promise<void> {
  const status = (await git(ctx, ['status', '--porcelain'])).trimEnd();
  if (status)
    throw new Stop(`There are uncommitted changes. Commit them, or remove them, and run it again.\n${status}`);
}

/** The branch of the checkout; stops on main and on no branch. */
export async function releaseBranch(ctx: Context): Promise<string> {
  const branch = (await git(ctx, ['branch', '--show-current'])).trim();
  if (!branch || branch === 'main') {
    throw new Stop(`Run it on the branch of a release; this is ${branch || 'a commit without a branch'}.`);
  }
  return branch;
}

/** The text of a file in a commit or a tree. */
export function fileAt(ctx: Context, tree: string, file: string): Promise<string> {
  return git(ctx, ['cat-file', 'blob', `${tree}:${file}`]);
}

/**
 * The migrations of a commit; each file is known by the hash of its content.
 * @param tree - the commit or the tree.
 */
export async function migrationsAt(ctx: Context, tree: string): Promise<Migrations> {
  const listing = await git(ctx, ['ls-tree', '-r', '-z', tree, '--', `${MIGRATIONS_FOLDER}/`]);
  const files = new Map<string, string>();
  for (const line of listing.split('\0').filter(Boolean)) {
    const [info, file] = line.split('\t');
    files.set(path.posix.relative(MIGRATIONS_FOLDER, file), info.split(' ')[2]);
  }
  if (!files.delete(JOURNAL)) return { journal: [], files };
  const journal = JSON.parse(await fileAt(ctx, tree, `${MIGRATIONS_FOLDER}/${JOURNAL}`)) as { entries: JournalEntry[] };
  return { journal: journal.entries, files };
}

/** Runs something with an index of its own, so the index of the checkout stays as it is. */
function withIndex<T>(ctx: Context, tree: string, run: (env: Record<string, string>) => Promise<T>): Promise<T> {
  return inTemporaryFolder(async (folder) => {
    const env = { GIT_INDEX_FILE: path.join(folder, 'index') };
    await git(ctx, ['read-tree', tree], { env });
    return run(env);
  });
}

/**
 * A tree with other files in it. Only objects are written: no branch, index, or file of the checkout changes.
 * @param tree - the tree to start from.
 * @param files - the new text of each file.
 */
export function treeWith(ctx: Context, tree: string, files: Map<string, string>): Promise<string> {
  return withIndex(ctx, tree, async (env) => {
    const lines = [...files].map(async ([file, text]) => {
      const hash = (await git(ctx, ['hash-object', '-w', '--stdin'], { input: text })).trim();
      return `100644 ${hash}\t${file}\n`;
    });
    await git(ctx, ['update-index', '--index-info'], { env, input: (await Promise.all(lines)).join('') });
    return (await git(ctx, ['write-tree'], { env })).trim();
  });
}

/**
 * A tree with the migrations folder of another commit.
 * @param tree - the tree to start from.
 * @param from - the commit to take the folder from.
 */
export function treeWithMigrationsOf(ctx: Context, tree: string, from: string): Promise<string> {
  return withIndex(ctx, tree, async (env) => {
    const files = await git(ctx, ['ls-files', '-z', '--', MIGRATIONS_FOLDER], { env });
    await git(ctx, ['update-index', '--force-remove', '-z', '--stdin'], { env, input: files });
    await git(ctx, ['read-tree', `--prefix=${MIGRATIONS_FOLDER}/`, `${from}:${MIGRATIONS_FOLDER}`], { env });
    return (await git(ctx, ['write-tree'], { env })).trim();
  });
}

/**
 * Writes files of a tree into a folder.
 * @param tree - the tree.
 * @param paths - the files and folders to write.
 * @param folder - where to write them.
 */
export function writeFiles(ctx: Context, tree: string, paths: string[], folder: string): Promise<void> {
  return withIndex(ctx, tree, async (env) => {
    const files = await git(ctx, ['ls-files', '-z', '--', ...paths], { env });
    await git(ctx, ['checkout-index', '-z', '--stdin', `--prefix=${folder}/`], { env, input: files });
  });
}

/** Writes texts into files of a temporary folder and gives their paths. */
function withFiles<T>(texts: Record<string, string>, run: (paths: string[]) => Promise<T>): Promise<T> {
  return inTemporaryFolder(async (folder) => {
    const files = Object.entries(texts).map(([name, text]) => ({ file: path.join(folder, name), text }));
    await Promise.all(files.map(({ file, text }) => fs.writeFile(file, text)));
    return run(files.map(({ file }) => file));
  });
}

/**
 * Merges the changes of two sides of a text.
 * @returns the merged text, or null when both changed the same lines.
 */
export async function mergeTexts(ctx: Context, ours: string, base: string, theirs: string): Promise<string | null> {
  if (ours === base) return theirs;
  if (theirs === base) return ours;
  return withFiles({ ours, base, theirs }, async (paths) => {
    const { code, stdout, output } = await ctx.exec('git', ['merge-file', '-p', '-q', ...paths]);
    // The code is the number of conflicts, 127 at most; above it, git failed.
    if (code > 127) throw new Error(`git merge-file failed: ${reasonOf({ code, output })}`);
    return code === 0 ? stdout : null;
  });
}

/**
 * Merges two commits without touching the checkout.
 * @returns the tree, where a file with a conflict has its markers, and the files with a conflict.
 */
export async function mergeTrees(
  ctx: Context,
  ours: string,
  theirs: string,
): Promise<{ tree: string; conflicts: string[] }> {
  const args = ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', ours, theirs];
  const result = await ctx.exec('git', args);
  const [tree, ...conflicts] = result.stdout.split('\0').filter(Boolean);
  // 1 means conflicts, and only together with a tree.
  if (result.code > 1 || !tree) throw failureOf(ctx.root, 'git', args, result);
  return { tree, conflicts };
}

/** The difference between two texts, line by line. */
export function differenceOf(ctx: Context, before: string, after: string): Promise<string> {
  return withFiles({ before, after }, async (paths) => {
    const { stdout } = await ctx.exec('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', ...paths]);
    return stdout.slice(Math.max(stdout.indexOf('@@'), 0)).trimEnd();
  });
}
