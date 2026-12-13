import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * Gives a function an empty folder and removes the folder after it, whatever happened.
 * @param run - gets the path of the folder.
 */
export async function inTemporaryFolder<T>(run: (folder: string) => Promise<T>): Promise<T> {
  // The real path: drizzle-kit compares paths, and the temporary folder of macOS is a link.
  const folder = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'grand-capital-release-')));
  try {
    return await run(folder);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}
