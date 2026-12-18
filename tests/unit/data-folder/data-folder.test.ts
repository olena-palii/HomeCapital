import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { moveOldFolder } from '../../../electron/data-folder';

/** A folder of the app as an older version left it: its database, its settings, the demo, and the snapshots. */
function oldFolder(root: string): string {
  const folder = path.join(root, 'grand-capital');
  fs.mkdirSync(path.join(folder, 'snapshots'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'data.db'), 'own data');
  fs.writeFileSync(path.join(folder, 'demo.db'), 'demo');
  fs.writeFileSync(path.join(folder, 'settings.json'), '{"backups":{"folder":"/Backups"}}');
  fs.writeFileSync(path.join(folder, 'snapshots', 'before-0049-2026-12-01-1200.db'), 'snapshot');
  return folder;
}

/** Every file of a folder with its text. */
function contentOf(folder: string): Record<string, string> {
  return Object.fromEntries(
    fs
      .readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((file) => fs.statSync(path.join(folder, file)).isFile())
      .sort()
      .map((file) => [file, fs.readFileSync(path.join(folder, file), 'utf8')]),
  );
}

describe('moveOldFolder', () => {
  const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gc-folder-'));

  it('moves the old folder to the new name with everything in it, and leaves no old folder', () => {
    const root = temp();
    const old = oldFolder(root);
    const before = contentOf(old);
    const renamed = path.join(root, 'home-capital');

    expect(moveOldFolder(old, renamed)).toEqual({ moved: true });

    expect(contentOf(renamed)).toEqual(before);
    expect(fs.existsSync(old)).toBe(false);
  });

  it('uses the new folder when both exist, and leaves the old one as it is', () => {
    const root = temp();
    const old = oldFolder(root);
    const before = contentOf(old);
    const renamed = path.join(root, 'home-capital');
    fs.mkdirSync(renamed);
    fs.writeFileSync(path.join(renamed, 'data.db'), 'new data');

    expect(moveOldFolder(old, renamed)).toEqual({ moved: false, reason: 'the new folder exists' });

    expect(contentOf(old)).toEqual(before);
    expect(contentOf(renamed)).toEqual({ 'data.db': 'new data' });
  });

  it('does nothing without an old folder, so the app makes a new database', () => {
    const root = temp();

    expect(moveOldFolder(path.join(root, 'grand-capital'), path.join(root, 'home-capital'))).toEqual({
      moved: false,
      reason: 'no old folder',
    });

    expect(fs.readdirSync(root)).toEqual([]);
  });

  it('answers why a rename failed and leaves the old folder as it is', () => {
    const root = temp();
    const old = oldFolder(root);
    const before = contentOf(old);

    const moved = moveOldFolder(old, path.join(root, 'missing', 'home-capital'));

    expect(moved).toMatchObject({ moved: false, reason: 'failed' });
    expect(contentOf(old)).toEqual(before);
  });
});
