import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type DatabasePaths = { dbPath: string; migrationsFolder: string; snapshotsFolder: string };

export type Snapshot = { path: string; madeAt: Date };

const SNAPSHOT_NAME = /^before-\d{4}-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(?:-(\d+))?\.db$/;

export function countApplied(sqlite: Database.Database): number {
  const table = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
    .get();
  if (!table) return 0;
  return (sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get() as { n: number }).n;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

function newSnapshotPath(snapshotsFolder: string, recorded: number, at: Date): string {
  fs.mkdirSync(snapshotsFolder, { recursive: true });
  const time = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}`;
  const minute = new Date(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()).getTime();
  const taken = fs
    .readdirSync(snapshotsFolder)
    .map((name) => snapshotOf(path.join(snapshotsFolder, name)))
    .filter((s) => s !== null && s.madeAt.getTime() === minute)
    .map((s) => s!.indexInMinute);
  const indexInMinute = taken.length === 0 ? 1 : Math.max(...taken) + 1;
  return path.join(
    snapshotsFolder,
    `before-${pad(recorded, 4)}-${time}${indexInMinute === 1 ? '' : `-${indexInMinute}`}.db`,
  );
}

const MAX_SNAPSHOTS = 5;

function snapshotOf(file: string): (Snapshot & { indexInMinute: number }) | null {
  const m = SNAPSHOT_NAME.exec(path.basename(file));
  if (!m) return null;
  const [year, month, day, hours, minutes] = m.slice(1, 6).map(Number);
  return { path: file, madeAt: new Date(year, month - 1, day, hours, minutes), indexInMinute: Number(m[6] ?? 1) };
}

export function listSnapshots(snapshotsFolder: string): Snapshot[] {
  if (!fs.existsSync(snapshotsFolder)) return [];
  return fs
    .readdirSync(snapshotsFolder)
    .map((name) => snapshotOf(path.join(snapshotsFolder, name)))
    .filter((s) => s !== null)
    .sort((a, b) => b.madeAt.getTime() - a.madeAt.getTime() || b.indexInMinute - a.indexInMinute)
    .map(({ path: file, madeAt }) => ({ path: file, madeAt }));
}

function pruneSnapshots(snapshotsFolder: string): void {
  for (const old of listSnapshots(snapshotsFolder).slice(MAX_SNAPSHOTS)) fs.rmSync(old.path, { force: true });
}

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

const NO_RECORDED_MIGRATION = 0;

function countAppliedOrNoneWhenUnreadable(dbPath: string): number {
  try {
    const sqlite = new Database(dbPath, { readonly: true, fileMustExist: true });
    try {
      return countApplied(sqlite);
    } finally {
      sqlite.close();
    }
  } catch {
    return NO_RECORDED_MIGRATION;
  }
}

export function moveToSnapshots(paths: DatabasePaths): string {
  const recorded = countAppliedOrNoneWhenUnreadable(paths.dbPath);
  const file = newSnapshotPath(paths.snapshotsFolder, recorded, new Date());
  fs.renameSync(paths.dbPath, file);
  pruneSnapshots(paths.snapshotsFolder);
  return file;
}
