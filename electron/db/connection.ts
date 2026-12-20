import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));

export type DrizzleDB = ReturnType<typeof drizzle> & { close: () => void };

function lettersInUkrainianCollatorOrder(from: number, to: number): string[] {
  const collator = new Intl.Collator('uk', { sensitivity: 'base' });
  return Array.from({ length: to - from + 1 }, (_, i) => String.fromCharCode(from + i))
    .filter((c) => /\p{L}/u.test(c))
    .sort(collator.compare);
}

const PRIVATE_USE_NUMBER_LENGTH_MARKS_START = 0xe000;
const PRIVATE_USE_LETTER_RANKS_START = 0xe100;

const LATIN_THEN_CYRILLIC_LETTER_RANKS = new Map(
  [...lettersInUkrainianCollatorOrder(0x0041, 0x024f), ...lettersInUkrainianCollatorOrder(0x0400, 0x04ff)].map(
    (c, i) => [c, String.fromCharCode(PRIVATE_USE_LETTER_RANKS_START + i)],
  ),
);

function lengthMarkThenDigitsSortingByValue(digits: string): string {
  const withoutLeadingZeros = digits.replace(/^0+(?=\d)/, '');
  const longestMarkedLength = PRIVATE_USE_LETTER_RANKS_START - PRIVATE_USE_NUMBER_LENGTH_MARKS_START - 1;
  const lengthMark = String.fromCharCode(
    PRIVATE_USE_NUMBER_LENGTH_MARKS_START + Math.min(withoutLeadingZeros.length, longestMarkedLength),
  );
  return lengthMark + withoutLeadingZeros;
}

function lettersReplacedByRanks(lowerCaseTextWithoutDigits: string): string {
  return [...lowerCaseTextWithoutDigits].map((c) => LATIN_THEN_CYRILLIC_LETTER_RANKS.get(c) ?? c).join('');
}

const isDigitRunOfSplitByCapturedGroup = (index: number) => index % 2 === 1;

function punctuationThenNumbersThenLatinThenCyrillicKey(s: string | null): string | null {
  if (s == null) return null;
  return s
    .normalize('NFC')
    .toLowerCase()
    .split(/(\d+)/)
    .map((part, i) =>
      isDigitRunOfSplitByCapturedGroup(i) ? lengthMarkThenDigitsSortingByValue(part) : lettersReplacedByRanks(part),
    )
    .join('');
}

const unicodeLowerInPlaceOfAsciiOnlyBuiltIn = (s: string | null) =>
  s == null ? null : s.normalize('NFC').toLowerCase();

export function openDb(source: string | Buffer): DrizzleDB {
  const sqlite = new Database(source);
  sqlite.pragma('foreign_keys = ON');
  sqlite.function('lower', { deterministic: true }, unicodeLowerInPlaceOfAsciiOnlyBuiltIn);
  sqlite.function('sort_key', { deterministic: true }, punctuationThenNumbersThenLatinThenCyrillicKey);
  const db = drizzle(sqlite) as DrizzleDB;
  db.close = () => sqlite.close();
  return db;
}

function createDb(dbPath: string): DrizzleDB {
  const db = openDb(dbPath);
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}

export const memoryDb = (): DrizzleDB => createDb(':memory:');
