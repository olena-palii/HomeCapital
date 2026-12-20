import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

/** Number formats an imported file may use, in the order they win when a value fits several. */
export const NUMBER_FORMATS = [
  { decimal: '.', group: '' }, // 1234.5
  { decimal: '.', group: ',' }, // 1,234.5
  { decimal: ',', group: '' }, // 1234,5
  { decimal: ',', group: ' ' }, // 1 234,5
  { decimal: ',', group: '.' }, // 1.234,5
  { decimal: '.', group: ' ' }, // 1 234.5
  { decimal: '.', group: "'" }, // 1'234.5
] as const;

export type NumberFormat = (typeof NUMBER_FORMATS)[number];

export const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD';
export const DEFAULT_NUMBER_FORMAT: NumberFormat = NUMBER_FORMATS[0];

/** Formats used to read date and number cells of an imported file. */
export type Formats = { dateFormat: string; numberFormat: NumberFormat };

export const DEFAULT_FORMATS: Formats = { dateFormat: DEFAULT_DATE_FORMAT, numberFormat: DEFAULT_NUMBER_FORMAT };

/**
 * A time after a date: a space or `T`, hours and minutes, then optional seconds with a fraction, AM or PM, and a time
 * zone (`Z`, `+02:00`, `+0200`).
 */
const TIME_SUFFIX = /[ T]\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?: ?[AaPp][Mm])?(?: ?(?:Z|[+-]\d{2}:?\d{2}))?$/;

/**
 * Drops the time written after a date: only the date of a date-time is kept.
 * @param value - trimmed cell value.
 * @returns the value without its time; the value itself when it has none.
 */
function dropTime(value: string): string {
  return value.replace(TIME_SUFFIX, '');
}

/**
 * Parses a date written in `format` strictly; a value with a time that does not fit is parsed without its time.
 * @param value - trimmed cell value.
 * @param format - dayjs format of the cell.
 * @returns the date, or undefined when the value does not fit the format.
 */
function parseIn(value: string, format: string): dayjs.Dayjs | undefined {
  const date = dayjs(value, format, true);
  if (date.isValid()) return date;
  const dateOnly = dropTime(value);
  if (dateOnly === value) return undefined;
  const withoutTime = dayjs(dateOnly, format, true);
  return withoutTime.isValid() ? withoutTime : undefined;
}

/**
 * Reads a date written in `format` strictly. A time after the date is dropped.
 * @param value - trimmed cell value.
 * @param format - dayjs format of the cell.
 * @returns the date as `YYYY-MM-DD`, or undefined when the value does not fit the format.
 */
export function readDate(value: string, format: string): string | undefined {
  return parseIn(value, format)?.format(DEFAULT_DATE_FORMAT);
}

/**
 * A time: hours and minutes, optional seconds with a fraction, AM or PM, and a time zone, which is read as written
 * and not applied.
 */
const TIME = String.raw`(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?(?: ?([AaPp])[Mm])?(?: ?(?:Z|[+-]\d{2}:?\d{2}))?$`;
const TIME_ALONE = new RegExp(`^${TIME}`);
const TIME_AFTER_DATE = new RegExp(`[ T]${TIME}`);

/**
 * Reads a cell that is a time as a whole.
 * @example
 * readTime('2:05 PM'); // => '14:05:00'
 * readTime('17:44:31.250+02:00'); // => '17:44:31'
 * readTime('24.12.2025 17:44:31'); // => undefined
 * @returns the time as `HH:mm:ss`, or undefined when the cell is not a time.
 */
export function readTime(value: string): string | undefined {
  return timeOf(TIME_ALONE.exec(value.trim()));
}

/**
 * Reads the time after a date and a space or `T`.
 * @example
 * readTimeAfterDate('24.12.2025 17:44:31'); // => '17:44:31'
 * readTimeAfterDate('2025-12-24T17:44:31.250Z'); // => '17:44:31'
 * readTimeAfterDate('2025-12-24'); // => undefined
 * @returns the time as `HH:mm:ss`, or undefined when the cell has none.
 */
export function readTimeAfterDate(value: string): string | undefined {
  return timeOf(TIME_AFTER_DATE.exec(value.trim()));
}

/** The time of a match of `TIME` as `HH:mm:ss`, or undefined when there is no match or it is out of range. */
function timeOf(match: RegExpExecArray | null): string | undefined {
  if (!match) return undefined;
  const [, h, m, s = '0', half] = match;
  let hours = Number(h);
  const [minutes, seconds] = [Number(m), Number(s)];
  if (half) {
    if (hours < 1 || hours > 12) return undefined;
    hours = (hours % 12) + (half.toLowerCase() === 'p' ? 12 : 0);
  }
  if (hours > 23 || minutes > 59 || seconds > 59) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Reads a number written in `format`: an optional leading minus (`-` or U+2212), digits, and an optional decimal part.
 * When the format groups, the digits are either groups of exactly 3 after the first 1-3, or not grouped at all. A
 * space group also matches no-break spaces.
 * @param value - trimmed cell value.
 * @returns the number, or undefined when the value does not fit the format.
 */
export function readNumber(value: string, format: NumberFormat): number | undefined {
  const signed = value.replace(/^\u2212/, '-');
  const normalized = format.group === ' ' ? signed.replace(/[\u00A0\u202F]/g, ' ') : signed;
  const d = escape(format.decimal);
  const integer = format.group ? `(?:\\d{1,3}(?:${escape(format.group)}\\d{3})+|\\d+)` : '\\d+';
  if (!new RegExp(`^-?${integer}(?:${d}\\d+)?$`).test(normalized)) return undefined;
  const plain = (format.group ? normalized.split(format.group).join('') : normalized).replace(format.decimal, '.');
  return Number(plain);
}

/**
 * Picks the number format that reads most of the values, provided it reads more than half of them.
 * Ties go to the earlier format in `NUMBER_FORMATS`.
 * @param values - cells of one number column; empty cells are skipped.
 * @returns the best format, or the default when none reads more than half.
 */
export function guessNumberFormat(values: string[]): NumberFormat {
  return pickFormat(values, NUMBER_FORMATS, DEFAULT_NUMBER_FORMAT, readNumber, () => 0);
}

const POPULAR_DATE_FORMATS = [
  'YYYY-MM-DD', // ISO 8601
  'DD/MM/YYYY', // Europe
  'MM/DD/YYYY', // US
  'DD.MM.YYYY', // Germany, Switzerland, Ukraine
  'DD-MM-YYYY',
  'D MMMM YYYY', // 5 December 2023
  'DD MMMM YYYY', // 05 December 2023
  'MMMM D, YYYY', // December 5, 2023
  'MMMM DD, YYYY', // December 05, 2023
  'D MMM YYYY', // 5 Dec 2023
  'DD MMM YYYY', // 05 Dec 2023
  'MMM D, YYYY', // Dec 5, 2023
  'MMM DD, YYYY', // Dec 05, 2023
  'D/M/YYYY',
  'M/D/YYYY',
  'MM/DD/YY',
  'DD/MM/YY',
  'YYYY-MM-DDTHH:mm:ss',
  'YYYY-MM-DD HH:mm:ss',
];

/** Popular formats first, then every year-first and year-last layout of 1-2 digit day/month and 2-4 digit year. */
const DATE_FORMATS = [...POPULAR_DATE_FORMATS, ...generateDateFormats()];

function generateDateFormats(): string[] {
  const formats: string[] = [];
  for (const sep of ['-', '/', '.']) {
    for (const y of ['YYYY', 'YY'])
      for (const m of ['MM', 'M']) for (const d of ['DD', 'D']) formats.push([y, m, d].join(sep));
    for (const y of ['YYYY', 'YY'])
      for (const m of ['MM', 'M'])
        for (const d of ['DD', 'D']) {
          formats.push([d, m, y].join(sep));
          formats.push([m, d, y].join(sep));
        }
  }
  return formats;
}

/**
 * Picks the date format that reads most of the values, provided it reads more than half of them.
 * Ties go to the higher score: dates in ascending or descending order, then (each worth the same) no date after
 * `today`, earliest year `EARLIEST_LIKELY_YEAR` or later, years spanning at most `MAX_LIKELY_YEAR_SPAN`, then an
 * earlier (more popular) format.
 * @param values - cells of one date column; empty cells are skipped.
 * @param today - local calendar date `YYYY-MM-DD`.
 * @returns the best format, or the default when none reads more than half.
 */
export function guessDateFormat(values: string[], today: string): string {
  const exact = (v: string, format: string) => {
    const date = dayjs(v, format, true);
    return date.isValid() ? date : undefined;
  };
  const score = (dates: dayjs.Dayjs[], index: number) => dateScore(dates, index, today);
  // A format that reads the values as they are written wins; only then are their times dropped.
  return (
    findFormat(values, DATE_FORMATS, exact, score) ??
    findFormat(values, DATE_FORMATS, parseIn, score) ??
    DEFAULT_DATE_FORMAT
  );
}

/**
 * Picks the candidate that reads most of the sampled values, provided it reads more than half of them.
 * Ties go to the higher score, then to the earlier candidate.
 * @param values - cells of one column; empty cells are skipped.
 * @param candidates - formats to try, most popular first.
 * @param fallback - format returned when no candidate reads more than half.
 * @param readFn - reads one value in a format; undefined when it does not fit.
 * @param score - tie-break score of a candidate from the values it read and its index in `candidates`.
 */
function pickFormat<F, T>(
  values: string[],
  candidates: readonly F[],
  fallback: F,
  readFn: (value: string, format: F) => T | undefined,
  score: (parsed: T[], index: number) => number,
): F {
  return findFormat(values, candidates, readFn, score) ?? fallback;
}

/**
 * The candidate `pickFormat` picks.
 * @returns the best candidate, or undefined when none reads more than half of the values.
 */
function findFormat<F, T>(
  values: string[],
  candidates: readonly F[],
  readFn: (value: string, format: F) => T | undefined,
  score: (parsed: T[], index: number) => number,
): F | undefined {
  const picked = sample(values);
  let best: F | undefined;
  let bestParsed = 0;
  let bestScore = -Infinity;
  for (const [index, format] of candidates.entries()) {
    // A candidate that reads half or fewer, or fewer than the best so far, cannot win.
    const parsed = parseIfMostFit(picked, format, readFn, Math.max(Math.floor(picked.length / 2) + 1, bestParsed));
    if (!parsed) continue;
    const s = score(parsed, index);
    if (parsed.length > bestParsed || (parsed.length === bestParsed && s > bestScore)) {
      best = format;
      bestParsed = parsed.length;
      bestScore = s;
    }
  }
  return best;
}

/**
 * Parses the values in one format, stopping as soon as too many fail for `min` of them to be parsed.
 * @param readFn - reads one value in a format; undefined when it does not fit.
 * @param min - fewest values that must be parsed.
 * @returns the parsed values, or undefined when fewer than `min` can be parsed.
 */
function parseIfMostFit<F, T>(
  values: string[],
  format: F,
  readFn: (value: string, format: F) => T | undefined,
  min: number,
): T[] | undefined {
  const allowedMisses = values.length - min;
  const parsed: T[] = [];
  let misses = 0;
  for (const value of values) {
    const x = readFn(value, format);
    if (x !== undefined) parsed.push(x);
    else if (++misses > allowedMisses) return undefined;
  }
  return parsed.length >= min ? parsed : undefined;
}

/** Earlier formats in `DATE_FORMATS` are more popular: the first gets this score, each later one 1 less. */
const POPULARITY_SCORE = 50;
/** Dates in order outweigh the other three signs together. */
const ORDER_SCORE = 400;
const SIGN_SCORE = 100;
const EARLIEST_LIKELY_YEAR = 2020;
const MAX_LIKELY_YEAR_SPAN = 5;

/**
 * Tie-break score of a date format; higher wins.
 * @param index - position of the format in `DATE_FORMATS`.
 * @param today - local calendar date `YYYY-MM-DD`.
 */
function dateScore(dates: dayjs.Dayjs[], index: number, today: string): number {
  let score = Math.max(0, POPULARITY_SCORE - index);
  const asc = dates.every((d, i) => i === 0 || !d.isBefore(dates[i - 1]));
  const desc = dates.every((d, i) => i === 0 || !d.isAfter(dates[i - 1]));
  if (asc || desc) score += ORDER_SCORE;
  if (dates.every((d) => d.format('YYYY-MM-DD') <= today)) score += SIGN_SCORE;
  const years = dates.map((d) => d.year());
  const minYear = Math.min(...years);
  if (minYear >= EARLIEST_LIKELY_YEAR) score += SIGN_SCORE;
  if (Math.max(...years) - minYear <= MAX_LIKELY_YEAR_SPAN) score += SIGN_SCORE;
  return score;
}

/** Half of the guessing sample: values taken from the start and from the end of a column. */
const SAMPLE_HALF = 500;

/** Unique non-empty trimmed values in order of first appearance; of many, those at the start and at the end. */
function sample(values: string[]): string[] {
  const unique = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
  if (unique.length <= SAMPLE_HALF * 2) return unique;
  return [...unique.slice(0, SAMPLE_HALF), ...unique.slice(-SAMPLE_HALF)];
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Formats a moment as the local calendar date `YYYY-MM-DD`. */
export function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
