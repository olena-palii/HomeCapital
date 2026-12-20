import fs from 'node:fs/promises';
import os from 'node:os';
import { describe, expect, test } from 'vitest';
import { execIn, type Context } from '../../../scripts/release-flow/context';
import { mergeTexts } from '../../../scripts/release-flow/git';
import { inTemporaryFolder } from '../../../scripts/release-flow/temporary';

function contextIn(root: string): Context {
  return { root, exec: execIn(root), log: () => {}, now: () => new Date(), sleep: async () => {} };
}

describe('release flow reasons', () => {
  test('the temporary folder is its real path, since drizzle-kit compares paths and the macOS tmpdir is a symlink', async () => {
    const [given, real] = await inTemporaryFolder(async (folder) => [folder, await fs.realpath(folder)]);

    expect(given).toBe(real);
  });

  test('a program that ends without reading its input gives its code, not an EPIPE error', async () => {
    const exec = execIn(os.tmpdir());

    const result = await exec('sh', ['-c', 'exit 3'], { input: 'x'.repeat(1 << 20) });

    expect(result.code).toBe(3);
  });

  test('git merge-file ends with the number of conflicts, so a conflict is no failure', async () => {
    const ctx = contextIn(os.tmpdir());

    const merged = await mergeTexts(ctx, 'a\nours\nc\n', 'a\nb\nc\n', 'a\ntheirs\nc\n');
    const clean = await mergeTexts(ctx, 'ours\nb\nc\n', 'a\nb\nc\n', 'a\nb\ntheirs\n');

    expect(merged).toBeNull();
    expect(clean).toBe('ours\nb\ntheirs\n');
  });
});
