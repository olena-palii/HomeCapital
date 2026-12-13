import { describe, expect, test } from 'vitest';
import {
  changeKind,
  isNextVersion,
  nextVersion,
  readVersion,
  withVersion,
} from '../../../scripts/release-flow/version';

describe('changeKind', () => {
  test.each([
    ['0.84.0', '0.84.1', 'patch'],
    ['0.84.0', '0.84.2', 'patch'],
    ['0.84.0', '0.85.0', 'minor'],
    ['0.84.3', '0.86.0', 'minor'],
    ['0.84.0', '1.0.0', 'major'],
    ['0.84.0', '0.84.0', 'none'],
    ['0.85.0', '0.84.9', 'lower'],
    ['0.9.0', '0.10.0', 'minor'],
  ])('%s to %s is %s', (base, version, kind) => {
    expect(changeKind(base, version)).toBe(kind);
  });

  test('refuses what is not a version', () => {
    expect(() => changeKind('0.84.0', '0.85')).toThrow("'0.85' is not a version");
  });
});

describe('nextVersion', () => {
  test.each([
    ['0.84.1', 'patch', '0.84.2'],
    ['0.84.1', 'minor', '0.85.0'],
    ['0.84.1', 'major', '1.0.0'],
  ] as const)('%s plus a %s is %s', (main, kind, next) => {
    expect(nextVersion(main, kind)).toBe(next);
  });
});

test('a version follows main only when it is one step from it', () => {
  expect(['0.84.2', '0.85.0', '1.0.0'].map((v) => isNextVersion('0.84.1', v))).toEqual([true, true, true]);
  expect(['0.84.1', '0.84.0', '0.84.3', '0.85.1', '0.86.0'].some((v) => isNextVersion('0.84.1', v))).toBe(false);
});

const lock = (root: string, app: string) => `{
  "name": "app",
  "version": "${root}",
  "lockfileVersion": 3,
  "packages": {
    "": {
      "name": "app",
      "version": "${app}",
      "dependencies": {
        "a": "^1.0.0"
      }
    },
    "node_modules/a": {
      "version": "0.84.0"
    }
  }
}
`;

test('a new version goes to the app only, not to its packages, and nothing else of the file changes', () => {
  expect(withVersion(lock('0.84.0', '0.84.0'), '0.85.0')).toBe(lock('0.85.0', '0.85.0'));
  expect(readVersion(lock('0.85.0', '0.85.0'))).toBe('0.85.0');
});

test('a lock file with two different versions of the app is refused', () => {
  expect(() => readVersion(lock('0.85.0', '0.84.0'))).toThrow('0.85.0 and 0.84.0');
});
