import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkLinks } from '../../../scripts/check-links';

/** A folder with the files given, by their path inside it. */
function folderOf(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-links-'));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

describe('checkLinks', () => {
  it('fails on a link to a missing file or heading, and names the file and the link', () => {
    const root = folderOf({
      'README.md': '# Title\n\nSee [the guide](docs/guide.md#start-here) and [nothing](docs/missing.md).\n',
      'docs/guide.md': '# Guide\n\n## Start Here\n\nBack to [the title](../README.md#title), [gone](#no-such-part).\n',
    });

    expect(checkLinks(root, ['README.md', 'docs/guide.md'])).toEqual([
      { file: 'README.md', line: 3, link: 'docs/missing.md', problem: 'no such file' },
      { file: 'docs/guide.md', line: 5, link: '#no-such-part', problem: 'no such heading' },
    ]);
  });

  it('reads headings as GitHub links to them, and leaves code and links to the web alone', () => {
    const root = folderOf({
      'a.md': [
        '# Data storage: `data.db` & backups',
        '## Rules',
        '## Rules',
        '[one](#data-storage-datadb--backups) [two](#rules-1) [web](https://example.com/x.md)',
        '`[code](missing.md)`',
        '```',
        '[fenced](missing.md)',
        '```',
        '![picture](shots/one.png)',
      ].join('\n'),
      'shots/one.png': 'png',
    });

    expect(checkLinks(root, ['a.md'])).toEqual([]);
  });

  it('passes on the docs of the project', () => {
    expect(checkLinks(process.cwd())).toEqual([]);
  });
});
