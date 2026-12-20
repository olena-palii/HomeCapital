import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function inTemporaryFolder<T>(run: (folder: string) => Promise<T>): Promise<T> {
  const symlinkedOnMacos = await fs.mkdtemp(path.join(os.tmpdir(), 'home-capital-release-'));
  const folder = await fs.realpath(symlinkedOnMacos);
  try {
    return await run(folder);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}
