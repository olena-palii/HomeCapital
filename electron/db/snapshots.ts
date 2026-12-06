import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

/** Where the database, the migrations of the running version, and the snapshots are. */
export type DatabasePaths = { dbPath: string; migrationsFolder: string; snapshotsFolder: string };

/** A copy of the database kept before it changed; `madeAt` is read from its name, to the minute. */
export type Snapshot = { path: string; madeAt: Date };

/** `before-{NNNN}-{YYYY-MM-DD-HHmm}.db`, with `-{n}` before the extension for a second one of the same minute. */
const NAME = /^before-\d{4}-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(?:-(\d+))?\.db$/;

/**
 * Counts migrations recorded by Drizzle.
 * @param sqlite - open connection.
 * @returns rows in `__drizzle_migrations`, or 0 before the table exists.
 */
export function countApplied(sqlite: Database.Database): number {
  const table = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
    .get();
  if (!table) return 0;
  return (sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get() as { n: number }).n;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/**
 * A free path for a new snapshot: `before-{NNNN}-{YYYY-MM-DD-HHmm}.db`, with `-2`, `-3`, ... before the extension
 * for the second, third, ... snapshot of the same minute, whatever the number of migrations of the others.
 * @param snapshotsFolder - the folder of the snapshots; created when missing.
 * @param recorded - the number of migrations recorded in the database.
 * @param at - the time of the snapshot.
 * @returns the path.
 */
function newSnapshotPath(snapshotsFolder: string, recorded: number, at: Date): string {
  fs.mkdirSync(snapshotsFolder, { recursive: true });
  const time = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}`;
  const minute = new Date(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()).getTime();
  const taken = fs
    .readdirSync(snapshotsFolder)
    .map((name) => snapshotOf(path.join(snapshotsFolder, name)))
    .filter((s) => s !== null && s.madeAt.getTime() === minute)
    .map((s) => s!.n);
  const n = taken.length === 0 ? 1 : Math.max(...taken) + 1;
  return path.join(snapshotsFolder, `before-${pad(recorded, 4)}-${time}${n === 1 ? '' : `-${n}`}.db`);
}

/** How many snapshots the folder keeps. */
const KEPT = 5;

/**
 * The snapshot a file of the snapshots folder is, by its name.
 * @param file - the path of the file.
 * @returns the snapshot with the number of its minute (1 for the first), or null for a file that is not one.
 */
function snapshotOf(file: string): (Snapshot & { n: number }) | null {
  const m = NAME.exec(path.basename(file));
  if (!m) return null;
  const [year, month, day, hours, minutes] = m.slice(1, 6).map(Number);
  return { path: file, madeAt: new Date(year, month - 1, day, hours, minutes), n: Number(m[6] ?? 1) };
}

/**
 * Snapshots of the folder, newest first; other files of the folder are not listed.
 * @param snapshotsFolder - the folder of the snapshots.
 * @returns the snapshots; none when the folder does not exist.
 */
export function listSnapshots(snapshotsFolder: string): Snapshot[] {
  if (!fs.existsSync(snapshotsFolder)) return [];
  return fs
    .readdirSync(snapshotsFolder)
    .map((name) => snapshotOf(path.join(snapshotsFolder, name)))
    .filter((s) => s !== null)
    .sort((a, b) => b.madeAt.getTime() - a.madeAt.getTime() || b.n - a.n)
    .map(({ path: file, madeAt }) => ({ path: file, madeAt }));
}

/**
 * Removes all but the newest snapshots of the folder.
 * @param snapshotsFolder - the folder of the snapshots.
 */
function pruneSnapshots(snapshotsFolder: string): void {
  for (const old of listSnapshots(snapshotsFolder).slice(KEPT)) fs.rmSync(old.path, { force: true });
}

/**
 * Writes a consistent copy of a database, on a connection of its own, so the app may have the database open. The copy
 * is written next to its place first and moved there only when it is whole; a failure leaves no file behind.
 * @param dbPath - the database file.
 * @param destPath - where the copy goes; a file that is there is replaced.
 */
export function copyDatabase(dbPath: string, destPath: string): void {
  const partial = `${destPath}.partial`;
  fs.rmSync(partial, { force: true });
  try {
    const sqlite = new Database(dbPath, { readonly: true, fileMustExist: true });
    try {
      sqlite.prepare('VACUUM INTO ?').run(partial);
    } finally {
      sqlite.close();
    }
    fs.renameSync(partial, destPath);
  } catch (err) {
    fs.rmSync(partial, { force: true });
    throw err;
  }
}

/**
 * Copies the database into the snapshots folder, consistent even while the app has it open, and removes all but the
 * 5 newest snapshots.
 * @param paths - the database and the snapshots folder.
 * @returns the snapshot made.
 */
export function takeSnapshot(paths: DatabasePaths): Snapshot {
  const sqlite = new Database(paths.dbPath, { readonly: true, fileMustExist: true });
  let recorded: number;
  try {
    recorded = countApplied(sqlite);
  } finally {
    sqlite.close();
  }
  const file = newSnapshotPath(paths.snapshotsFolder, recorded, new Date());
  copyDatabase(paths.dbPath, file);
  pruneSnapshots(paths.snapshotsFolder);
  return { path: file, madeAt: snapshotOf(file)!.madeAt };
}

/**
 * Moves the database into the snapshots folder, and removes all but the 5 newest snapshots. Nothing may have the
 * database open.
 * @param paths - the database and the snapshots folder.
 * @returns the path of the snapshot.
 */
export function moveToSnapshots(paths: DatabasePaths): string {
  let recorded = 0;
  try {
    const sqlite = new Database(paths.dbPath, { readonly: true, fileMustExist: true });
    try {
      recorded = countApplied(sqlite);
    } finally {
      sqlite.close();
    }
  } catch {
    // A file that cannot be read is kept as it is, as a snapshot of no recorded migration.
  }
  const file = newSnapshotPath(paths.snapshotsFolder, recorded, new Date());
  fs.renameSync(paths.dbPath, file);
  pruneSnapshots(paths.snapshotsFolder);
  return file;
}
