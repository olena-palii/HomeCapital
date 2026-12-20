export const MIGRATIONS_FOLDER = 'electron/db/migrations';
export const JOURNAL = 'meta/_journal.json';

export type JournalEntry = { idx: number; version: string; when: number; tag: string; breakpoints: boolean };

type ContentByPathInTheFolder = Map<string, string>;

export type Migrations = { journal: JournalEntry[]; files: ContentByPathInTheFolder };

type PlaceInTheJournal = number;

export const migrationNumber = (idx: PlaceInTheJournal): string => String(idx).padStart(4, '0');

export const snapshotPath = (idx: PlaceInTheJournal): string => `meta/${migrationNumber(idx)}_snapshot.json`;

const sameEntry = (a: JournalEntry, b: JournalEntry | undefined): boolean =>
  b !== undefined && a.idx === b.idx && a.when === b.when && a.tag === b.tag;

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

export function laterThan(whenDrizzleKitGave: number, main: JournalEntry[]): number {
  const drizzleRunsOnlyLaterThanTheLastRan = main.map((entry) => entry.when + 1);
  return Math.max(whenDrizzleKitGave, ...drizzleRunsOnlyLaterThanTheLastRan);
}

export function compareGenerated(sql: {
  before: string;
  after: string;
  ours: string;
}): 'same' | 'hand edits' | 'differs' {
  if (sql.before.trimEnd() !== sql.after.trimEnd()) return 'differs';
  return sql.ours.trimEnd() === sql.after.trimEnd() ? 'same' : 'hand edits';
}
