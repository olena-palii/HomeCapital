import { describe, expect, test } from 'vitest';
import {
  compareGenerated,
  inspectMigrations,
  laterThan,
  orderProblems,
  type Migrations,
} from '../../../scripts/release-flow/migrations';

const entry = (idx: number, tag: string, when: number) => ({ idx, version: '6', when, tag, breakpoints: true });

/** A migrations folder: each migration is its tag and its SQL; the content stands for the hash of a file. */
function folder(...migrations: [tag: string, sql: string, when: number][]): Migrations {
  return {
    journal: migrations.map(([tag, , when]) => entry(Number(tag.slice(0, 4)), tag, when)),
    files: new Map(
      migrations.flatMap(([tag, sql]) => [
        [`${tag}.sql`, sql],
        [`meta/${tag.slice(0, 4)}_snapshot.json`, `snapshot of ${tag}`],
      ]),
    ),
  };
}

const base = folder(['0000_first', 'a', 100], ['0001_second', 'b', 200]);

describe('inspectMigrations', () => {
  test('no migration of its own', () => {
    expect(inspectMigrations(base, base)).toEqual({ own: null, problems: [] });
  });

  test('one migration of its own', () => {
    const head = folder(['0000_first', 'a', 100], ['0001_second', 'b', 200], ['0002_mine', 'c', 300]);
    expect(inspectMigrations(base, head)).toEqual({ own: entry(2, '0002_mine', 300), problems: [] });
  });

  test('two new migrations are refused', () => {
    const head = folder(
      ['0000_first', 'a', 100],
      ['0001_second', 'b', 200],
      ['0002_mine', 'c', 300],
      ['0003_more', 'd', 400],
    );
    expect(inspectMigrations(base, head).problems).toEqual([
      'There are 2 new migrations (0002_mine, 0003_more); a release has one at most. Generate them again as one.',
    ]);
  });

  test('a changed and a deleted migration of main are refused', () => {
    expect(inspectMigrations(base, folder(['0000_first', 'changed', 100])).problems).toEqual([
      'Migrations that are on main were changed or deleted: 0000_first.sql, 0001_second.sql, meta/0001_snapshot.json. Restore them.',
      'The journal has other entries for the migrations that are on main. Restore them.',
    ]);
  });

  test('a migration without its snapshot and its entry in the journal is refused', () => {
    const head = folder(['0000_first', 'a', 100], ['0001_second', 'b', 200]);
    head.files.set('0002_mine.sql', 'c');
    expect(inspectMigrations(base, head).problems).toEqual([
      'The new migration 0002_mine is not complete: it needs its SQL file, its snapshot, and its entry in the journal.',
    ]);
  });
});

describe('orderProblems', () => {
  test('right after the last of main, and later', () => {
    expect(orderProblems(entry(2, '0002_mine', 300), base.journal)).toEqual([]);
  });

  test('a number that is taken or skipped', () => {
    expect(orderProblems(entry(1, '0001_mine', 300), base.journal)).toEqual([
      'The migration 0001_mine must have the number 0002, right after 0001_second.',
    ]);
    expect(orderProblems(entry(2, '0003_mine', 300), base.journal)).toHaveLength(1);
  });

  test('a date that is not later than the last one', () => {
    expect(orderProblems(entry(2, '0002_mine', 200), base.journal)).toEqual([
      "The 'when' of 0002_mine in the journal is not later than the one of 0001_second, so a database would skip it.",
    ]);
  });
});

test('laterThan keeps a later date and moves an earlier one past the last', () => {
  expect(laterThan(300, base.journal)).toBe(300);
  expect(laterThan(150, base.journal)).toBe(201);
});

describe('compareGenerated', () => {
  const view = 'DROP VIEW `v`;--> statement-breakpoint\nCREATE VIEW `v` AS select 1;';
  const edited = `${view}\nINSERT INTO a VALUES (1);`;
  const other = view.replace('select 1', 'select 2');
  test.each([
    ['nothing edited', view, view, view, 'same'],
    ['edited by hand only', view, view, edited, 'hand edits'],
    ['the generated part differs', view, other, view, 'differs'],
    ['the generated part differs, and it was edited', view, other, edited, 'differs'],
    ['written by hand, nothing generated', '', '', 'UPDATE a SET id = 1;', 'hand edits'],
  ])('%s', (_, before, after, ours, result) => {
    expect(compareGenerated({ before, after, ours })).toBe(result);
  });

  test('empty lines at the end make no difference', () => {
    expect(compareGenerated({ before: `${view}\n`, after: view, ours: `${view}\n\n` })).toBe('same');
  });
});
