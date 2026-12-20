import fs from 'node:fs';

export const OLD_NAME = 'grand-capital';

export type FolderMove =
  | { moved: true }
  | { moved: false; reason: 'the new folder exists' | 'no old folder' }
  | { moved: false; reason: 'failed'; message: string };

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
