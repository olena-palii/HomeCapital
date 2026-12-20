import { RuleTester } from 'eslint';
import { afterAll, describe, it } from 'vitest';
import { noComments } from '../../../scripts/eslint-rules/no-comments.js';

new (Object.assign(RuleTester, { afterAll, describe, it }))().run('no-comments', noComments, {
  valid: [
    'const a = 1;',
    '// eslint-disable-next-line no-console -- the CLI prints its report\nconsole.log(1);',
    '/* eslint-disable no-console -- the CLI prints its report */\nconsole.log(1);\n/* eslint-enable no-console */',
    '/// <reference types="node" />\nconst a = 1;',
    '// @ts-expect-error the library types miss the option\nconst a = 1;',
  ],
  invalid: [
    { code: '// a line comment\nconst a = 1;', errors: [{ messageId: 'comment' }] },
    { code: '/** A doc comment. */\nconst a = 1;', errors: [{ messageId: 'comment' }] },
    { code: '/* a block comment */\nconst a = 1;', errors: [{ messageId: 'comment' }] },
    {
      code: '// eslint-disable-next-line no-console\nconsole.log(1);',
      errors: [{ messageId: 'comment' }],
    },
    { code: '// @ts-expect-error\nconst a = 1;', errors: [{ messageId: 'comment' }] },
  ],
});
