import { changelogDate, placeSection, takeSection } from './changelog';
import { reasonOf, Stop, type Context } from './context';
import { moveAside, requireClosed, staleDatabase } from './dev-database';
import { generateMigration } from './drizzle';
import {
  commitOf,
  commonCommit,
  differenceOf,
  fetchMain,
  fileAt,
  git,
  mergeTexts,
  mergeTrees,
  migrationsAt,
  releaseBranch,
  requireClean,
  treeWith,
  treeWithMigrationsOf,
} from './git';
import {
  compareGenerated,
  inspectMigrations,
  JOURNAL,
  laterThan,
  MIGRATIONS_FOLDER,
  orderProblems,
  snapshotPath,
  type JournalEntry,
} from './migrations';
import { changeKind, nextVersion, readVersion, withVersion } from './version';

const PACKAGE_FILES = ['package.json', 'package-lock.json'];
const CHANGELOG = 'CHANGELOG.md';

/** What a sync did. */
export type Synced = {
  /** The commit of main the branch has now. */
  main: string;
  /** The commit of the branch. */
  head: string;
  /** The branch got a new commit. */
  changed: boolean;
};

/** The three commits of a sync: the branch, main, and the last commit they share. */
type Commits = { head: string; main: string; base: string };

/** Files to write into a commit. */
type Files = [file: string, text: string][];

/**
 * Brings main into the branch with a merge commit and gives the release its version, its place in the changelog, and
 * its migration number on top of main.
 *
 * Everything is worked out on objects of git first; the branch and the files move once, at the end, so a stop or a
 * failure leaves them as they were.
 * @returns what it did; nothing changes when main is in and all is right.
 */
export async function syncMain(ctx: Context): Promise<Synced> {
  const branch = await releaseBranch(ctx);
  await requireClean(ctx);
  const main = await fetchMain(ctx);
  const head = await commitOf(ctx, 'HEAD');
  const base = await commonCommit(ctx, head, main);
  const commits = { head, main, base };

  const { version, packages, conflicts } = await mergePackages(ctx, commits);
  const own = await ownMigration(ctx, commits);
  const merged = base === main ? { tree: head, conflicts: [] } : await mergeTrees(ctx, head, main);
  const changelog = await mergeChangelog(ctx, commits, version);
  if (!changelog) conflicts.push(CHANGELOG);

  // The migrations of main never change, so the folder is the one of main with our migration on top: a conflict in
  // it is only two migrations of one number.
  const renumbers = own !== null && orderProblems(own, (await migrationsAt(ctx, main)).journal).length > 0;
  const settled = (file: string) =>
    PACKAGE_FILES.includes(file) || file === CHANGELOG || (renumbers && file.startsWith(`${MIGRATIONS_FOLDER}/`));
  conflicts.push(...merged.conflicts.filter((file) => !settled(file)));
  if (!changelog || conflicts.length > 0) {
    throw new Stop(
      'main and the branch changed the same lines, and the branch was left as it was:\n' +
        `${conflicts.map((file) => `  ${file}`).join('\n')}\n` +
        "Merge it by hand ('git merge origin/main'), commit, and run it again.",
    );
  }

  // Without conflict markers from here on: drizzle-kit reads package.json and the schema from this tree.
  const resolved = await treeWith(ctx, merged.tree, new Map([...packages, [CHANGELOG, changelog.kept]]));
  const renumbered = renumbers ? await renumber(ctx, commits, resolved, own) : { tree: resolved, files: [] };
  const commitTree = (text: string) =>
    treeWith(ctx, renumbered.tree, new Map([...renumbered.files, [CHANGELOG, text]]));
  if (base === main && (await commitTree(changelog.kept)) === (await treeOf(ctx, head))) {
    await move(ctx, main, head, head);
    return { main, head, changed: false };
  }

  // The date of the release moves only together with something else, so a release does not change every day.
  const synced = await commit(ctx, commits, await commitTree(changelog.dated), branch);
  await move(ctx, main, head, synced);
  ctx.log(`${base === main ? 'Fixed' : 'Merged main into'} ${branch}: version ${version}.`);
  return { main, head: synced, changed: true };
}

async function treeOf(ctx: Context, commit: string): Promise<string> {
  return (await git(ctx, ['rev-parse', `${commit}^{tree}`])).trim();
}

/**
 * The package files with the changes of both sides and the version of the release.
 * @returns the version, the text of each file, and the files where both sides changed the same lines.
 */
async function mergePackages(
  ctx: Context,
  { head, main, base }: Commits,
): Promise<{ version: string; packages: Files; conflicts: string[] }> {
  const [ours, mains, start] = await Promise.all(
    [head, main, base].map(async (commit) => readVersion(await fileAt(ctx, commit, 'package.json'))),
  );
  const kind = changeKind(start, ours);
  if (kind === 'lower') {
    throw new Stop(
      `The version ${ours} is lower than ${start}, where the branch started from main, so the kind of the release is ` +
        `not known. Set ${nextVersion(mains, 'patch')} for a patch or ${nextVersion(mains, 'minor')} for a minor.`,
    );
  }
  // A branch in work may have no version yet; it has the one of main then.
  const version = kind === 'none' ? mains : nextVersion(mains, kind);

  const packages: Files = [];
  const conflicts: string[] = [];
  for (const file of PACKAGE_FILES) {
    const texts = await Promise.all([head, base, main].map((commit) => fileAt(ctx, commit, file)));
    const [a, b, c] = texts.map((text) => withVersion(text, version));
    const text = await mergeTexts(ctx, a, b, c);
    if (text === null) conflicts.push(file);
    else packages.push([file, text]);
  }
  return { version, packages, conflicts };
}

/**
 * The changelog of main with the section of the release on top.
 * @param version - the version of the release.
 * @returns the changelog with the date the section has (`kept`) and with the date of today (`dated`), or null when
 *   both sides changed the same lines of older sections.
 */
async function mergeChangelog(
  ctx: Context,
  { head, main, base }: Commits,
  version: string,
): Promise<{ kept: string; dated: string } | null> {
  const ours = readVersion(await fileAt(ctx, head, 'package.json'));
  const [text, start, mains] = await Promise.all([head, base, main].map((commit) => fileAt(ctx, commit, CHANGELOG)));
  // Without a version of its own, the branch has the one of main, and the section of that is not its section.
  const isSet = takeSection(start, ours).section === null;
  const { section, rest } = takeSection(text, isSet ? ours : null);
  const changelog = await mergeTexts(ctx, rest, start, mains);
  if (changelog === null) return null;
  if (section === null) return { kept: changelog, dated: changelog };
  return {
    kept: placeSection(changelog, section, version),
    dated: placeSection(changelog, section, version, changelogDate(ctx.now())),
  };
}

/** The migration the branch adds; stops when the branch changed those of main or adds more than one. */
async function ownMigration(ctx: Context, { head, base }: Commits): Promise<JournalEntry | null> {
  const { own, problems } = inspectMigrations(await migrationsAt(ctx, base), await migrationsAt(ctx, head));
  if (problems.length > 0) throw new Stop(problems.join('\n'));
  return own;
}

const BY_HAND =
  "Make it again by hand, as 'Migrations' in electron/README.md says. Show the new SQL to the user before anything is merged.";

/**
 * Makes our migration again on top of those of main.
 * @param tree - the merged tree, with every conflict outside the migrations solved.
 * @param own - our migration, as the branch has it.
 * @returns the tree with the migrations of main, and the files of our migration under its new number.
 */
async function renumber(
  ctx: Context,
  { head, main, base }: Commits,
  tree: string,
  own: JournalEntry,
): Promise<{ tree: string; files: Files }> {
  const name = own.tag.replace(/^\d+_/, '');
  const merged = await treeWithMigrationsOf(ctx, tree, main);
  const started = await treeWithMigrationsOf(ctx, head, base);
  const ours = await fileAt(ctx, head, `${MIGRATIONS_FOLDER}/${own.tag}.sql`);
  const made = await Promise.allSettled([started, merged].map((on) => generateMigration(ctx, on, name)));
  const [before, after] = made.map((result) => {
    if (result.status === 'fulfilled') return result.value;
    const err: unknown = result.reason;
    throw err instanceof Stop ? new Stop(`${own.tag} cannot get another number. ${err.message}\n${BY_HAND}`) : err;
  });
  const sql = { ours, before: before?.sql ?? '', after: after?.sql ?? '' };
  if (compareGenerated(sql) === 'differs') {
    throw new Stop(
      `The migration ${own.tag} is another one on top of main, so its SQL has to be made again. The branch was left ` +
        'as it was.\nWhat drizzle-kit generates on the old main (-) and on the new one (+):\n\n' +
        `${await differenceOf(ctx, sql.before, sql.after)}\n\n${BY_HAND}`,
    );
  }

  // A migration written by hand changes nothing drizzle-kit sees, and still needs its snapshot and its entry.
  const generated = after ?? (await generateMigration(ctx, merged, name, true))!;
  const { journal } = await migrationsAt(ctx, main);
  const entry = { ...generated.entry, when: laterThan(generated.entry.when, journal) };
  const mains = JSON.parse(await fileAt(ctx, main, `${MIGRATIONS_FOLDER}/${JOURNAL}`)) as object;
  ctx.log(`The migration ${own.tag} is ${entry.tag} on top of main; its SQL is the same.`);
  return {
    tree: merged,
    files: [
      [`${MIGRATIONS_FOLDER}/${entry.tag}.sql`, ours],
      [`${MIGRATIONS_FOLDER}/${snapshotPath(entry.idx)}`, generated.snapshot],
      [`${MIGRATIONS_FOLDER}/${JOURNAL}`, JSON.stringify({ ...mains, entries: [...journal, entry] }, null, 2)],
    ],
  };
}

/** Makes the commit of a sync: a merge of main, or a change on top of the branch when main is in already. */
async function commit(ctx: Context, { head, main, base }: Commits, tree: string, branch: string): Promise<string> {
  const parents = base === main ? [head] : [head, main];
  const message = base === main ? 'Set the version of the release' : `Merge main into ${branch}`;
  return (await git(ctx, ['commit-tree', tree, ...parents.flatMap((parent) => ['-p', parent]), '-m', message])).trim();
}

/**
 * Moves the branch and the files of the checkout to a commit, installs the packages when main changed them, and
 * puts the development database aside when it ran our migration as it was before. A failure moves the branch back.
 */
async function move(ctx: Context, main: string, from: string, to: string): Promise<void> {
  const database = await staleDatabase(ctx, main, to);
  if (database) await requireClosed(ctx, database);
  const lock = async (commit: string) => withVersion(await fileAt(ctx, commit, 'package-lock.json'), '0.0.0');
  const install = (await lock(from)) !== (await lock(to));

  if (from !== to) await git(ctx, ['merge', '--ff-only', '--quiet', to]);
  try {
    if (install) await installPackages(ctx);
    if (database) {
      // The app may have been opened since the first look.
      await requireClosed(ctx, database);
      await moveAside(ctx, database);
    }
  } catch (err) {
    // The tree was clean, so this takes back only the commit made above; it refuses to lose a change made since.
    if (from !== to) await git(ctx, ['reset', '--keep', '--quiet', from]);
    throw err;
  }
}

async function installPackages(ctx: Context): Promise<void> {
  ctx.log('main changed the packages: npm ci');
  const { code, output } = await ctx.exec('npm', ['ci']);
  if (code !== 0) {
    throw new Stop(
      `The packages of main could not be installed, and the branch was left as it was. Run 'npm ci'.\n${reasonOf({ code, output })}`,
    );
  }
}
