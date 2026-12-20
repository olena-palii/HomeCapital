import { describe, expect, it } from 'vitest';
import { stripComments } from '../../../scripts/strip-comments';

describe('strip-comments', () => {
  it('removes line, block, and doc comments with the lines they stand on', () => {
    const code = '/** A doc. */\nconst a = 1; // why\n/* block */\nconst b = 2;\n';
    expect(stripComments('a.ts', code)).toBe('const a = 1;\nconst b = 2;\n');
  });

  it('keeps tool directives and triple-slash references', () => {
    const code =
      '/// <reference types="node" />\n// eslint-disable-next-line no-console -- prints\nconsole.log(1);\n// @ts-expect-error the option is untyped\nconst a: number = "x";\n';
    expect(stripComments('a.ts', code)).toBe(code);
  });

  it('keeps comment-like text inside strings, templates, and regular expressions', () => {
    const code = "const url = 'https://a.test';\nconst t = `/* not */`;\nconst re = /\\/\\//;\n";
    expect(stripComments('a.ts', code)).toBe(code);
  });

  it('removes a JSX comment with its braces and keeps JSX text', () => {
    const code = 'const el = (\n  <div>\n    {/* why */}\n    See https://a.test // here\n  </div>\n);\n';
    expect(stripComments('a.tsx', code)).toBe('const el = (\n  <div>\n    See https://a.test // here\n  </div>\n);\n');
  });
});
