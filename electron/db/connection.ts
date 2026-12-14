import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));

export type DrizzleDB = ReturnType<typeof drizzle> & { close: () => void };

/**
 * Letters of `from`..`to` in the letter order of the Ukrainian collator.
 * @param from - first code point.
 * @param to - last code point.
 * @returns the letters of the range, sorted.
 */
function sortedLetters(from: number, to: number): string[] {
  const collator = new Intl.Collator('uk', { sensitivity: 'base' });
  return Array.from({ length: to - from + 1 }, (_, i) => String.fromCharCode(from + i))
    .filter((c) => /\p{L}/u.test(c))
    .sort(collator.compare);
}

/** First private-use code point of a number's length mark; letter ranks follow at `LETTERS_START`. */
const NUMBERS_START = 0xe000;
const LETTERS_START = 0xe100;

/** Rank of every Latin and then Cyrillic letter, as a private-use code point; whatever script order the locale prefers. */
const LETTER_RANKS = new Map(
  [...sortedLetters(0x0041, 0x024f), ...sortedLetters(0x0400, 0x04ff)].map((c, i) => [
    c,
    String.fromCharCode(LETTERS_START + i),
  ]),
);

/**
 * Key of a run of digits: a mark of its length, then the digits without leading zeros, so numbers sort by value.
 * @param digits - run of ASCII digits.
 * @returns the key.
 */
function numberKey(digits: string): string {
  const n = digits.replace(/^0+(?=\d)/, '');
  return String.fromCharCode(NUMBERS_START + Math.min(n.length, LETTERS_START - NUMBERS_START - 1)) + n;
}

/**
 * Key of text without digits: every Latin and Cyrillic letter replaced by its rank.
 * @param text - lower-case text without digits.
 * @returns the key.
 */
function lettersKey(text: string): string {
  return [...text].map((c) => LETTER_RANKS.get(c) ?? c).join('');
}

/**
 * Key that sorts text in alphanumeric order ignoring case: punctuation first, then numbers by value, then Latin, then
 * Cyrillic.
 * @param s - text, or null.
 * @returns the key, or null for null.
 */
function sortKey(s: string | null): string | null {
  if (s == null) return null;
  return (
    s
      .normalize('NFC')
      .toLowerCase()
      .split(/(\d+)/)
      // Splitting by a captured group puts the digit runs at the odd indexes.
      .map((part, i) => (i % 2 === 1 ? numberKey(part) : lettersKey(part)))
      .join('')
  );
}

/**
 * Opens a database that is already migrated (e.g. by `runMigrations`) and applies the connection settings.
 * @param source - SQLite file path, `:memory:`, or the bytes of a database, opened in memory as a copy.
 * @returns the drizzle-wrapped connection.
 */
export function openDb(source: string | Buffer): DrizzleDB {
  const sqlite = new Database(source);
  sqlite.pragma('foreign_keys = ON');
  // Override SQLite's built-in lower() which is ASCII-only — needed for case-insensitive search over Unicode (e.g. Cyrillic) text.
  sqlite.function('lower', { deterministic: true }, (s: string | null) =>
    s == null ? null : s.normalize('NFC').toLowerCase(),
  );
  // Alphanumeric order of text, for `SortSpec.alphanumeric`.
  sqlite.function('sort_key', { deterministic: true }, sortKey);
  const db = drizzle(sqlite) as DrizzleDB;
  db.close = () => sqlite.close();
  return db;
}

/**
 * Opens a database and applies all migrations from the source tree's migrations folder.
 * @param dbPath - SQLite file path, or `:memory:`.
 * @returns the drizzle-wrapped connection.
 */
function createDb(dbPath: string): DrizzleDB {
  const db = openDb(dbPath);
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}

export const memoryDb = (): DrizzleDB => createDb(':memory:');
