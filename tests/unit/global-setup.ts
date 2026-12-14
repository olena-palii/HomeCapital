import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { memoryDb } from '@db';

declare module 'vitest' {
  export interface ProvidedContext {
    /** File of the migrated database that `memoryDb` of the unit tests copies. */
    migratedDb: string;
  }
}

/**
 * Migrates one database for all unit tests and provides its file; every test gets a copy of it.
 * @param project - the unit project.
 * @returns the teardown, which removes the file.
 */
export default function setup(project: TestProject): () => void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-migrated-'));
  const file = path.join(dir, 'data.db');
  const migrate = () => {
    const db = memoryDb();
    fs.writeFileSync(file, db.$client.serialize());
    db.close();
  };
  migrate();
  project.provide('migratedDb', file);
  // In watch mode a migration can change between the runs.
  project.onTestsRerun(migrate);
  return () => fs.rmSync(dir, { recursive: true, force: true });
}
