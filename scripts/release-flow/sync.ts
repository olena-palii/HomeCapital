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

type MainTheBranchHasNow = string;
type BranchGotANewCommit = boolean;

export type Synced = {
  main: MainTheBranchHasNow;
  head: string;
  changed: BranchGotANewCommit;
};

type LastCommitTheyShare = string;
type Commits = { head: string; main: string; base: LastCommitTheyShare };

type FilesToWriteIntoACommit = [file: string, text: string][];
type Files = FilesToWriteIntoACommit;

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

  const renumbers = own !== null && orderProblems(own, (await migrationsAt(ctx, main)).journal).length > 0;
  const onlyTwoMigrationsOfOneNumberSinceThoseOfMainNeverChange = (file: string) =>
    renumbers && file.startsWith(`${MIGRATIONS_FOLDER}/`);
  const settled = (file: string) =>
    PACKAGE_FILES.includes(file) || file === CHANGELOG || onlyTwoMigrationsOfOneNumberSinceThoseOfMainNeverChange(file);
  conflicts.push(...merged.conflicts.filter((file) => !settled(file)));
  if (!changelog || conflicts.length > 0) {
    throw new Stop(
      'main and the branch changed the same lines, and the branch was left as it was:\n' +
        `${conflicts.map((file) => `  ${file}`).join('\n')}\n` +
        "Merge it by hand ('git merge origin/main'), commit, and run it again.",
    );
  }

  const withoutConflictMarkersSinceDrizzleKitReadsIt = await treeWith(
    ctx,
    merged.tree,
    new Map([...packages, [CHANGELOG, changelog.kept]]),
  );
  const resolved = withoutConflictMarkersSinceDrizzleKitReadsIt;
  const renumbered = renumbers ? await renumber(ctx, commits, resolved, own) : { tree: resolved, files: [] };
  const commitTree = (text: string) =>
    treeWith(ctx, renumbered.tree, new Map([...renumbered.files, [CHANGELOG, text]]));
  const nothingElseChangedSoTheDateStays =
    base === main && (await commitTree(changelog.kept)) === (await treeOf(ctx, head));
  if (nothingElseChangedSoTheDateStays) {
    await moveBranchAndFilesOnceAtTheEnd(ctx, main, head, head);
    return { main, head, changed: false };
  }

  const synced = await commit(ctx, commits, await commitTree(changelog.dated), branch);
  await moveBranchAndFilesOnceAtTheEnd(ctx, main, head, synced);
  ctx.log(`${base === main ? 'Fixed' : 'Merged main into'} ${branch}: version ${version}.`);
  return { main, head: synced, changed: true };
}

async function treeOf(ctx: Context, commit: string): Promise<string> {
  return (await git(ctx, ['rev-parse', `${commit}^{tree}`])).trim();
}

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
  const inWorkWithoutAVersionYet = kind === 'none';
  const version = inWorkWithoutAVersionYet ? mains : nextVersion(mains, kind);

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

type BothChangedTheSameLinesOfOlderSections = null;

async function mergeChangelog(
  ctx: Context,
  { head, main, base }: Commits,
  version: string,
): Promise<{ kept: string; dated: string } | BothChangedTheSameLinesOfOlderSections> {
  const ours = readVersion(await fileAt(ctx, head, 'package.json'));
  const [text, start, mains] = await Promise.all([head, base, main].map((commit) => fileAt(ctx, commit, CHANGELOG)));
  const ownVersionSinceMainHasNoSectionOfIt = takeSection(start, ours).section === null;
  const { section, rest } = takeSection(text, ownVersionSinceMainHasNoSectionOfIt ? ours : null);
  const changelog = await mergeTexts(ctx, rest, start, mains);
  if (changelog === null) return null;
  if (section === null) return { kept: changelog, dated: changelog };
  return {
    kept: placeSection(changelog, section, version),
    dated: placeSection(changelog, section, version, changelogDate(ctx.now())),
  };
}

async function ownMigration(ctx: Context, { head, base }: Commits): Promise<JournalEntry | null> {
  const { own, problems } = inspectMigrations(await migrationsAt(ctx, base), await migrationsAt(ctx, head));
  if (problems.length > 0) throw new Stop(problems.join('\n'));
  return own;
}

const BY_HAND =
  "Make it again by hand, as 'Migrations' in electron/README.md says. Show the new SQL to the user before anything is merged.";

async function renumber(
  ctx: Context,
  { head, main, base }: Commits,
  mergedWithConflictsOutsideMigrationsSolved: string,
  own: JournalEntry,
): Promise<{ tree: string; files: Files }> {
  const tree = mergedWithConflictsOutsideMigrationsSolved;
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

  const handWrittenNeedsItsSnapshotAndEntryToo = true;
  const generated = after ?? (await generateMigration(ctx, merged, name, handWrittenNeedsItsSnapshotAndEntryToo))!;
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

async function commit(ctx: Context, { head, main, base }: Commits, tree: string, branch: string): Promise<string> {
  const parents = base === main ? [head] : [head, main];
  const message = base === main ? 'Set the version of the release' : `Merge main into ${branch}`;
  return (await git(ctx, ['commit-tree', tree, ...parents.flatMap((parent) => ['-p', parent]), '-m', message])).trim();
}

async function moveBranchAndFilesOnceAtTheEnd(ctx: Context, main: string, from: string, to: string): Promise<void> {
  const database = await staleDatabase(ctx, main, to);
  if (database) await requireClosed(ctx, database);
  const lock = async (commit: string) => withVersion(await fileAt(ctx, commit, 'package-lock.json'), '0.0.0');
  const install = (await lock(from)) !== (await lock(to));

  if (from !== to) await git(ctx, ['merge', '--ff-only', '--quiet', to]);
  try {
    if (install) await installPackages(ctx);
    if (database) {
      const mayHaveBeenOpenedSinceTheFirstLook = database;
      await requireClosed(ctx, mayHaveBeenOpenedSinceTheFirstLook);
      await moveAside(ctx, database);
    }
  } catch (err) {
    const refusesToLoseAChangeMadeSinceTheCleanStart = '--keep';
    if (from !== to) await git(ctx, ['reset', refusesToLoseAChangeMadeSinceTheCleanStart, '--quiet', from]);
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
