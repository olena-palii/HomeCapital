import { changelogProblems, releaseOf } from './changelog';
import { Stop, type Context } from './context';
import { generateMigration } from './drizzle';
import { commitOf, commonCommit, fetchMain, fileAt, git, migrationsAt, requireClean } from './git';
import { pullRequest, pullRequestOf, type PullRequest } from './github';
import { inspectMigrations, MIGRATIONS_FOLDER, orderProblems, snapshotPath, type JournalEntry } from './migrations';
import { changeKind, isNextVersion, nextVersion, readVersion } from './version';

/** Options of `check:release`. */
export type CheckOptions = {
  /**
   * A pull request that is being opened: its version is not the last word yet, so it only has to be higher than the
   * one the branch started from.
   */
  preliminary?: boolean;
  /** The number of the pull request, where there is no branch to find it by, as in the Quality gate. */
  pr?: number;
  /**
   * The check runs in the Quality gate, which has one commit and no history: the branch merged into main by GitHub.
   * It is told by the gate itself, never by the clone: a clone on a computer can have its history cut too.
   */
  gate?: boolean;
};

/**
 * Checks that the branch can be released on top of main: the version, the changelog, the title and the description
 * of the pull request, and the migration. Changes nothing; stops with every problem it found.
 */
export async function checkRelease(ctx: Context, options: CheckOptions = {}): Promise<void> {
  await requireClean(ctx);
  const main = await fetchMain(ctx, options.gate);
  const version = readVersion(await fileAt(ctx, 'HEAD', 'package.json'));
  let pr: PullRequest | null = null;
  if (options.pr !== undefined) pr = await pullRequest(ctx, options.pr);
  else if (!options.preliminary) {
    pr = await pullRequestOf(ctx, (await git(ctx, ['branch', '--show-current'])).trim());
  }

  const problems = await releaseProblems(ctx, main, options);
  if (pr) problems.push(...(await descriptionProblems(ctx, pr)));
  if (problems.length > 0) throw new Stop(problems.join('\n'));
  ctx.log(
    `Release ${version} is right: version, changelog, migration${pr ? `, title and description of #${pr.number}` : ''}.`,
  );
}

/**
 * What is wrong in the release of the last commit, apart from its pull request.
 * @param main - the commit of main.
 * @returns one entry for each problem.
 */
export async function releaseProblems(
  ctx: Context,
  main: string,
  { preliminary = false, gate = false }: CheckOptions = {},
): Promise<string[]> {
  const head = await commitOf(ctx, 'HEAD');
  const against = gate ? main : await commonCommit(ctx, head, main);
  if (against !== main && !preliminary) {
    const now = readVersion(await fileAt(ctx, main, 'package.json'));
    return [`main has moved to ${now} and is not in the branch. Run 'npm run sync:main'.`];
  }
  return [
    ...(await versionProblems(ctx, against, head, preliminary)),
    ...(await migrationProblems(ctx, against, head, preliminary)),
  ];
}

/** What is wrong in the version and the changelog. */
async function versionProblems(ctx: Context, main: string, head: string, preliminary: boolean): Promise<string[]> {
  const [mains, version] = await Promise.all(
    [main, head].map(async (commit) => readVersion(await fileAt(ctx, commit, 'package.json'))),
  );
  if (version === mains) {
    return [
      `The version is not set: ${version} is the version of main. Set the next one with ` +
        `'npm version ${nextVersion(mains, 'patch')} --no-git-tag-version' (or ${nextVersion(mains, 'minor')}) and ` +
        'add its section to CHANGELOG.md.',
    ];
  }

  const problems: string[] = [];
  const right = preliminary ? changeKind(mains, version) !== 'lower' : isNextVersion(mains, version);
  if (!right) {
    const next = (['patch', 'minor', 'major'] as const).map((kind) => nextVersion(mains, kind)).join(', ');
    problems.push(
      `The version ${version} does not follow ${mains} of main: it must be one of ${next}. 'npm run sync:main' sets it.`,
    );
  }
  let lock: string;
  try {
    lock = readVersion(await fileAt(ctx, head, 'package-lock.json'));
  } catch (err) {
    lock = (err as Error).message;
  }
  if (lock !== version) {
    problems.push(`package-lock.json does not have the version ${version} of package.json: ${lock}`);
  }
  const [changelog, mainChangelog] = await Promise.all(
    [head, main].map((commit) => fileAt(ctx, commit, 'CHANGELOG.md')),
  );
  return [...problems, ...changelogProblems(changelog, mainChangelog, version)];
}

/** What is wrong in the migrations, and whether they give the schema. */
async function migrationProblems(ctx: Context, main: string, head: string, preliminary: boolean): Promise<string[]> {
  const [mains, ours] = await Promise.all([main, head].map((commit) => migrationsAt(ctx, commit)));
  const { own, problems } = inspectMigrations(mains, ours);
  if (own) {
    problems.push(...orderProblems(own, mains.journal));
    problems.push(...(await snapshotProblems(ctx, main, head, own, mains.journal)));
  }
  if (problems.length > 0 || preliminary) return problems;

  // The schema can differ from the migrations only where the branch changed one of them.
  const sources = ['electron/db', 'drizzle.config.ts'];
  if ((await ctx.exec('git', ['diff', '--quiet', main, head, '--', ...sources])).code === 0) return [];
  const wrong = "The schema has changes no migration makes: run 'npm run db:generate'.";
  try {
    const missing = await generateMigration(ctx, head, 'missing');
    return missing ? [`${wrong} It would add:\n${missing.sql.trim()}`] : [];
  } catch (err) {
    // A question about a rename is asked only when the schema differs.
    if (err instanceof Stop) return [`${wrong} ${err.message}`];
    throw err;
  }
}

/** Whether the snapshot of our migration was made on top of the last one of main. */
async function snapshotProblems(
  ctx: Context,
  main: string,
  head: string,
  own: JournalEntry,
  journal: JournalEntry[],
): Promise<string[]> {
  if (journal.length === 0) return [];
  const last = journal[journal.length - 1];
  const read = async (commit: string, idx: number) =>
    JSON.parse(await fileAt(ctx, commit, `${MIGRATIONS_FOLDER}/${snapshotPath(idx)}`)) as {
      id: string;
      prevId: string;
    };
  const [before, after] = await Promise.all([read(main, last.idx), read(head, own.idx)]);
  return after.prevId === before.id
    ? []
    : [`The snapshot of ${own.tag} was not made on top of the one of ${last.tag}. Generate the migration again.`];
}

/**
 * What is wrong in the title and the description of a pull request: they are the name and the text of the section of
 * the version, and nothing else. A release without a section gets no answer here.
 */
export async function descriptionProblems(ctx: Context, pr: PullRequest): Promise<string[]> {
  const version = readVersion(await fileAt(ctx, 'HEAD', 'package.json'));
  const release = releaseOf(await fileAt(ctx, 'HEAD', 'CHANGELOG.md'), version);
  if (!release) return [];
  const problems: string[] = [];
  if (pr.title !== release.name) {
    problems.push(`The title of pull request #${pr.number} is '${pr.title}', not '${release.name}'.`);
  }
  // The website writes the ends of lines its own way.
  if (pr.body.replace(/\r\n/g, '\n').trim() !== release.notes) {
    problems.push(
      `The description of pull request #${pr.number} is not the changelog section of ${version}. Update it with ` +
        `'gh pr edit ${pr.number} --title "${release.name}" --body-file <section-file>'.`,
    );
  }
  return problems;
}
