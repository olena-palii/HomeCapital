import { describe, expect, it } from 'vitest';
import { commentsOf } from '../../../scripts/check-comments';

const linesOf = (file: string, text: string) => commentsOf(file, text).map((comment) => comment.line);

describe('check-comments', () => {
  it('finds a whole-line and a trailing comment in YAML', () => {
    expect(linesOf('ci.yml', '# a reason\nname: Build # why\nrun: echo hi\n')).toEqual([1, 2]);
  });

  it('reads a hash inside quotes or a word as text, not as a comment', () => {
    expect(linesOf('ci.yml', 'run: echo "a # b"\nkey: \'#fff\'\nurl: a#b\n')).toEqual([]);
  });

  it('keeps the shebang of a shell script and a shellcheck directive with a reason', () => {
    const script = '#!/bin/bash\n# shellcheck disable=SC2086 -- the words are split on purpose\necho $1\n';
    expect(linesOf('hook.sh', script)).toEqual([]);
  });

  it('finds a shell comment and a shellcheck directive without a reason', () => {
    expect(linesOf('hook.sh', '#!/bin/bash\n# reads the input\n# shellcheck disable=SC2086\n')).toEqual([2, 3]);
  });

  it('finds JS comments but not a URL or a slash inside a string', () => {
    const code = "const url = 'https://example.test/a';\n// a reason\nconst re = /a\\/b/; /* why */\n";
    expect(linesOf('key.mjs', code)).toEqual([2, 3]);
  });

  it('finds CSS and HTML comments', () => {
    expect(linesOf('theme.css', 'a {\n  color: red; /* why */\n}\n')).toEqual([2]);
    expect(linesOf('index.html', '<body>\n<!-- why -->\n</body>\n')).toEqual([2]);
  });

  it('checks no other file type', () => {
    expect(linesOf('notes.md', '# Heading\n<!-- note -->\n')).toEqual([]);
  });
});
