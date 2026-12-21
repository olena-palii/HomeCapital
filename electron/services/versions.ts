import { createHash } from 'node:crypto';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  ReadRepository,
  Repository,
  VersionChange,
  VersionKind,
  VersionSource,
  versions,
  versionsView,
} from '@db';
import { errorNotFound, inTransaction } from './core';
import type { Result, Transact } from './core';
import type { FileService, SaveFileResult } from './files';

export type { VersionChange, VersionKind, VersionSource };

type VersionRow = InferSelectModel<typeof versions>;
type VersionInsert = InferInsertModel<typeof versions>;
type VersionListRow = (typeof versionsView)['$inferSelect'];

export type VersionDto = {
  id: number;
  kind: VersionKind;
  created_at: number;
  source: VersionSource;
  items: number;
  size: number;
  current: boolean;
};

export type VersionList = { versions: VersionDto[]; total_size: number };

export type SavedVersion = { id: number; added: boolean };

export type SkippedItem = { name: string; message: string };

export type VersionRestore = { items: number; failed: SkippedItem[]; saved_version: number | null };

export interface VersionedSet {
  toFile(): string;
  replaceAll(text: string): Result<{ items: number; failed: SkippedItem[] }>;
}

function itemsOf(content: string): number {
  const parsed = JSON.parse(content) as unknown[] | { formats: unknown[] };
  return Array.isArray(parsed) ? parsed.length : parsed.formats.length;
}

const FILE_PREFIX: Record<VersionKind, string> = { rules: 'rules', statement_formats: 'statement-formats' };

const pad = (n: number) => String(n).padStart(2, '0');

function fileNameOf({ kind, created_at: createdAt }: VersionRow): string {
  const at = new Date(createdAt * 1000);
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  return `${FILE_PREFIX[kind]}-version-${day}-${pad(at.getHours())}${pad(at.getMinutes())}.json`;
}

const hashOf = (content: string) => createHash('sha256').update(content).digest('hex');

const dtoOf = (
  { id, kind, created_at: createdAt, source, items, size, hash }: VersionListRow,
  currentHash: string,
): VersionDto => ({
  current: hash === currentHash,
  id,
  kind,
  created_at: createdAt,
  source,
  items,
  size,
});

export class VersionStore {
  constructor(
    private readonly table: Repository<VersionRow, VersionInsert>,
    private readonly listed: ReadRepository<VersionListRow>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  take(kind: VersionKind, content: string, source: VersionSource): SavedVersion {
    const hash = hashOf(content);
    const [latest] = this.list(kind);
    if (latest?.hash === hash) return { id: latest.id, added: false };
    const { inserted } = this.table.insert([
      {
        kind,
        source,
        content,
        items: itemsOf(content),
        size: Buffer.byteLength(content, 'utf8'),
        hash,
        created_at: Math.floor(this.now().getTime() / 1000),
      },
    ]);
    return { id: inserted[0].id, added: true };
  }

  list(kind: VersionKind): VersionListRow[] {
    return this.listed.export({
      selection: { oneOf: [{ column: 'kind', values: [kind] }] },
      sort: [{ column: 'id', order: 'desc' }],
    });
  }

  removeAll(): void {
    this.table.delete({});
  }

  delete(id: number): { deleted: number } {
    return { deleted: this.table.delete([id]).deleted.length };
  }

  find(id: number): VersionRow | undefined {
    return this.table.find({ id })[0];
  }
}

export class VersionService {
  constructor(
    private readonly store: VersionStore,
    private readonly sets: Record<VersionKind, VersionedSet>,
    private readonly files: FileService,
    private readonly transact: Transact,
  ) {}

  list(kind: VersionKind): VersionList {
    const rows = this.store.list(kind);
    const currentHash = hashOf(this.sets[kind].toFile());
    return {
      versions: rows.map((row) => dtoOf(row, currentHash)),
      total_size: rows.reduce((sum, row) => sum + row.size, 0),
    };
  }

  save(kind: VersionKind): Result<SavedVersion> {
    return { ok: true, data: this.store.take(kind, this.sets[kind].toFile(), 'saved') };
  }

  file(id: number): Result<string> {
    const version = this.store.find(id);
    return version ? { ok: true, data: version.content } : { ok: false, issues: [{ message: errorNotFound(id) }] };
  }

  async download(id: number): Promise<Result<SaveFileResult>> {
    const version = this.store.find(id);
    if (!version) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    return this.files.saveText(fileNameOf(version), version.content);
  }

  delete(id: number): Result<{ deleted: number }> {
    const { deleted } = this.store.delete(id);
    return deleted === 0 ? { ok: false, issues: [{ message: errorNotFound(id) }] } : { ok: true, data: { deleted } };
  }

  restore(id: number, source: 'restore' | 'mcp' = 'restore'): Result<VersionRestore> {
    const version = this.store.find(id);
    if (!version) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    return this.replace(version.kind, version.content, source);
  }

  replace(kind: VersionKind, content: string, source: VersionChange): Result<VersionRestore> {
    const set = this.sets[kind];
    return inTransaction(this.transact, (): Result<VersionRestore> => {
      const before = set.toFile();
      const replaced = set.replaceAll(content);
      if (!replaced.ok) return replaced;
      const after = set.toFile();
      if (after === before) return { ok: true, data: { ...replaced.data, saved_version: null } };
      const saved = this.store.take(kind, before, 'edits');
      this.store.take(kind, after, source);
      return { ok: true, data: { ...replaced.data, saved_version: saved.id } };
    });
  }
}
