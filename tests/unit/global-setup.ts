import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { memoryDb } from '@db';

declare module 'vitest' {
  export interface ProvidedContext {
    migratedDb: string;
  }
}

export default function migrateOneDatabaseForAllUnitTests(project: TestProject): () => void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-migrated-'));
  const file = path.join(dir, 'data.db');
  const migrate = () => {
    const db = memoryDb();
    fs.writeFileSync(file, db.$client.serialize());
    db.close();
  };
  migrate();
  project.provide('migratedDb', file);
  project.onTestsRerun(migrate);
  return () => fs.rmSync(dir, { recursive: true, force: true });
}
