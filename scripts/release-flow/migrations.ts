/** Where the migrations are, and where drizzle-kit writes them (`drizzle.config.ts`). */
export const MIGRATIONS_FOLDER = 'electron/db/migrations';
export const JOURNAL = 'meta/_journal.json';

/** An entry of `meta/_journal.json`. */
export type JournalEntry = { idx: number; version: string; when: number; tag: string; breakpoints: boolean };

/** A migrations folder: its journal, and what each other file holds, by its path in the folder. */
export type Migrations = { journal: JournalEntry[]; files: Map<string, string> };

/**
 * A migration number as it is written in the names of files.
 * @param idx - the place of the migration in the journal.
 */
export const migrationNumber = (idx: number): string => String(idx).padStart(4, '0');

/**
 * The path of the snapshot of a migration in the folder.
 * @param idx - the place of the migration in the journal.
 */
export const snapshotPath = (idx: number): string => `meta/${migrationNumber(idx)}_snapshot.json`;

const sameEntry = (a: JournalEntry, b: JournalEntry | undefined): boolean =>
  b !== undefined && a.idx === b.idx && a.when === b.when && a.tag === b.tag;

/**
 * Finds the migration a branch adds and checks that it left the others alone.
 * @param main - the migrations that are on main.
 * @param branch - the migrations of the branch, made on top of them.
 * @returns the entry of the new migration, or null when there is none, and one sentence for each problem.
 */
export function inspectMigrations(
  main: Migrations,
  branch: Migrations,
): { own: JournalEntry | null; problems: string[] } {
  const problems: string[] = [];
  const touched = [...main.files].filter(([file, content]) => branch.files.get(file) !== content).map(([file]) => file);
  if (touched.length > 0) {
    problems.push(`Migrations that are on main were changed or deleted: ${touched.join(', ')}. Restore them.`);
  }
  if (!main.journal.every((entry, i) => sameEntry(entry, branch.journal[i]))) {
    problems.push('The journal has other entries for the migrations that are on main. Restore them.');
    return { own: null, problems };
  }

  const entries = branch.journal.slice(main.journal.length);
  const added = [...branch.files.keys()].filter((file) => !main.files.has(file));
  const tags = new Set([
    ...entries.map((entry) => entry.tag),
    ...added.filter((file) => file.endsWith('.sql')).map((file) => file.slice(0, -'.sql'.length)),
  ]);
  if (tags.size > 1) {
    problems.push(
      `There are ${tags.size} new migrations (${[...tags].join(', ')}); a release has one at most. Generate them again as one.`,
    );
    return { own: null, problems };
  }
  if (tags.size === 0 && added.length === 0) return { own: null, problems };

  const [own] = entries;
  if (!own || added.length !== 2 || !added.includes(`${own.tag}.sql`) || !added.includes(snapshotPath(own.idx))) {
    const [name = added[0]] = tags;
    problems.push(
      `The new migration ${name} is not complete: it needs its SQL file, its snapshot, and its entry in the journal.`,
    );
    return { own: null, problems };
  }
  return { own, problems };
}

/**
 * What is wrong in the place of a new migration.
 * @param own - the entry of the new migration.
 * @param main - the journal it goes on top of.
 * @returns one sentence for each problem.
 */
export function orderProblems(own: JournalEntry, main: JournalEntry[]): string[] {
  const last = main[main.length - 1];
  const idx = last ? last.idx + 1 : 0;
  const problems: string[] = [];
  if (own.idx !== idx || !own.tag.startsWith(`${migrationNumber(idx)}_`)) {
    const after = last ? `, right after ${last.tag}` : '';
    problems.push(`The migration ${own.tag} must have the number ${migrationNumber(idx)}${after}.`);
  }
  if (last && own.when <= last.when) {
    problems.push(
      `The 'when' of ${own.tag} in the journal is not later than the one of ${last.tag}, so a database would skip it.`,
    );
  }
  return problems;
}

/**
 * The `when` of a new migration: Drizzle runs only a migration later than the last one a database ran.
 * @param when - the date drizzle-kit gave it.
 * @param main - the journal it goes on top of.
 */
export function laterThan(when: number, main: JournalEntry[]): number {
  return Math.max(when, ...main.map((entry) => entry.when + 1));
}

/**
 * Whether the SQL of a migration can go on top of the migrations main brought.
 *
 * What was edited by hand is the difference between `before` and `ours`. When the generated part did not change,
 * `ours` is right as it is, with its edits; when it changed, only a person can put the edits on the new one.
 * @param sql - `before`: generated on top of the migrations the branch started from; `after`: generated on top of
 *   those of main; `ours`: the file of the branch.
 */
export function compareGenerated(sql: {
  before: string;
  after: string;
  ours: string;
}): 'same' | 'hand edits' | 'differs' {
  if (sql.before.trimEnd() !== sql.after.trimEnd()) return 'differs';
  return sql.ours.trimEnd() === sql.after.trimEnd() ? 'same' : 'hand edits';
}
