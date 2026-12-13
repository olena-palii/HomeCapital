import { describe, expect, test } from 'vitest';
import { changelogProblems, placeSection, releaseOf, takeSection } from '../../../scripts/release-flow/changelog';

const intro = '# Changelog\n\nAll notable changes.\n\n';
const first = '## [0.83.0] - 2026-12-11 - Bank Dates\n\n### Added\n\n- Dates.\n';
const second = '## [0.84.0] - 2026-12-11 - Built-in Rules\n\n### Added\n\n- Rules.\n\n';
const main = intro + second + first;
const own = '## [0.84.1] - 2026-12-12 - Quick Fix\n\n### Fixed\n\n- A bug.\n\n';
const unreleased = '## [Unreleased]\n\n### Fixed\n\n- A bug.\n\n';

describe('takeSection', () => {
  test('gives the section of the version and the changelog without it', () => {
    expect(takeSection(intro + own + second + first, '0.84.1')).toEqual({ section: own, rest: main });
  });

  test.each([['0.84.1'], [null]])('gives the section in progress when the version %s has none', (version) => {
    expect(takeSection(intro + unreleased + second + first, version)).toEqual({ section: unreleased, rest: main });
  });

  test('gives no section when there is none', () => {
    expect(takeSection(main, '0.84.1')).toEqual({ section: null, rest: main });
  });

  test('the version is matched as a whole', () => {
    expect(takeSection(main, '0.8').section).toBeNull();
  });
});

describe('placeSection', () => {
  test('puts the section on top with the number and the date given, the name and the text kept', () => {
    expect(placeSection(main, own, '0.85.1', '2026-12-13')).toBe(
      `${intro}## [0.85.1] - 2026-12-13 - Quick Fix\n\n### Fixed\n\n- A bug.\n\n${second}${first}`,
    );
  });

  test('keeps the date of the section without another one', () => {
    expect(placeSection(main, own, '0.84.1')).toBe(intro + own + second + first);
  });

  test('keeps one empty line before the next section', () => {
    expect(placeSection(main, own.trimEnd(), '0.84.1')).toBe(intro + own + second + first);
  });

  test('leaves the heading of a section in progress', () => {
    expect(placeSection(main, unreleased, '0.84.1', '2026-12-13')).toBe(intro + unreleased + second + first);
  });
});

test('the release of a version is the name and the text of its section', () => {
  expect(releaseOf(intro + own + second + first, '0.84.1')).toEqual({
    name: 'Quick Fix',
    notes: '### Fixed\n\n- A bug.',
  });
});

describe('changelogProblems', () => {
  test('none for the changelog of main with the section on top', () => {
    expect(changelogProblems(intro + own + second + first, main, '0.84.1')).toEqual([]);
  });

  test.each([
    ['no section', main, "CHANGELOG.md has no section of 0.84.1: add '## [0.84.1] - <date> - <name>' on top."],
    [
      'no name',
      `${intro}## [0.84.1] - 2026-12-12\n\n- A bug.\n\n${second}${first}`,
      "The heading of 0.84.1 in CHANGELOG.md is not '## [0.84.1] - <date> - <name>'.",
    ],
    [
      'an empty section',
      `${intro}## [0.84.1] - 2026-12-12 - Quick Fix\n\n${second}${first}`,
      'The section of 0.84.1 in CHANGELOG.md is empty.',
    ],
    ['a section below another', intro + second + own + first, 'The section of 0.84.1 is not on top of CHANGELOG.md.'],
    [
      'a section in progress',
      intro + unreleased + own + second + first,
      'CHANGELOG.md has an [Unreleased] section: move its entries to the section of 0.84.1.',
    ],
    ['a lost section', intro + own + first, 'CHANGELOG.md has lost the sections of main: 0.84.0.'],
    [
      'a section of no release',
      `${intro}${own}## [0.84.5] - 2026-12-12 - Other\n\n- X.\n\n${second}${first}`,
      'CHANGELOG.md has sections that are neither of this version nor on main: 0.84.5.',
    ],
  ])('%s', (_, changelog, problem) => {
    expect(changelogProblems(changelog, main, '0.84.1')).toContain(problem);
  });
});
