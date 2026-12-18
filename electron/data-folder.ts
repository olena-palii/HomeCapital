import fs from 'node:fs';

/** The name of the app before 1.0.0, and so of the folders of its data and its logs. */
export const OLD_NAME = 'grand-capital';

/** What `moveOldFolder` did. */
export type FolderMove =
  | { moved: true }
  | { moved: false; reason: 'the new folder exists' | 'no old folder' }
  | { moved: false; reason: 'failed'; message: string };

/**
 * Moves the folder of an older name to the new one, with one rename, so there is one database: the old folder is never
 * copied, changed, or deleted. Runs before anything opens a file in either.
 * @param oldFolder - the folder of the old name.
 * @param newFolder - the folder of the new name.
 * @returns moved; or not, because the new folder exists, there is no old one, or the rename failed, with its reason.
 */
export function moveOldFolder(oldFolder: string, newFolder: string): FolderMove {
  if (fs.existsSync(newFolder)) return { moved: false, reason: 'the new folder exists' };
  if (!fs.existsSync(oldFolder)) return { moved: false, reason: 'no old folder' };
  try {
    fs.renameSync(oldFolder, newFolder);
    return { moved: true };
  } catch (err) {
    return { moved: false, reason: 'failed', message: err instanceof Error ? err.message : String(err) };
  }
}
