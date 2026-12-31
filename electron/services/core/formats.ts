import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

export const NUMBER_FORMATS = [
  { decimal: '.', group: '' },
  { decimal: '.', group: ',' },
  { decimal: ',', group: '' },
  { decimal: ',', group: ' ' },
  { decimal: ',', group: '.' },
  { decimal: '.', group: ' ' },
  { decimal: '.', group: "'" },
] as const;

export type NumberFormat = (typeof NUMBER_FORMATS)[number];

export const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD';
export const DEFAULT_NUMBER_FORMAT: NumberFormat = NUMBER_FORMATS[0];

export type Formats = { dateFormat: string; numberFormat: NumberFormat };

export const DEFAULT_FORMATS: Formats = { dateFormat: DEFAULT_DATE_FORMAT, numberFormat: DEFAULT_NUMBER_FORMAT };

const TIME_SUFFIX = /[ T]\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?: ?[AaPp][Mm])?(?: ?(?:Z|[+-]\d{2}:?\d{2}))?$/;

function dropTime(value: string): string {
  return value.replace(TIME_SUFFIX, '');
}

function parseDateLenientTime(value: string, format: string): dayjs.Dayjs | undefined {
  const date = dayjs(value, format, true);
  if (date.isValid()) return date;
  const dateOnly = dropTime(value);
  if (dateOnly === value) return undefined;
  const withoutTime = dayjs(dateOnly, format, true);
  return withoutTime.isValid() ? withoutTime : undefined;
}

export function readDate(value: string, format: string): string | undefined {
  return parseDateLenientTime(value, format)?.format(DEFAULT_DATE_FORMAT);
}

const TIME_ZONE_READ_AS_WRITTEN_NOT_APPLIED = String.raw`(?: ?(?:Z|[+-]\d{2}:?\d{2}))?`;
const TIME = String.raw`(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?(?: ?([AaPp])[Mm])?${TIME_ZONE_READ_AS_WRITTEN_NOT_APPLIED}$`;
const TIME_ALONE = new RegExp(`^${TIME}`);
const TIME_AFTER_DATE = new RegExp(`[ T]${TIME}`);

export function readTime(value: string): string | undefined {
  return timeOf(TIME_ALONE.exec(value.trim()));
}

export function readTimeAfterDate(value: string): string | undefined {
  return timeOf(TIME_AFTER_DATE.exec(value.trim()));
}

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

const LEADING_UNICODE_MINUS = /^\u2212/;
const NO_BREAK_SPACES = /[\u00A0\u202F]/g;
const SCIENTIFIC_EXPONENT = String.raw`[eE][+-]?\d{1,2}`;
const SCIENTIFIC_NUMBER = new RegExp(String.raw`\d${SCIENTIFIC_EXPONENT}$`);

export function readNumber(value: string, format: NumberFormat): number | undefined {
  const signed = value.replace(LEADING_UNICODE_MINUS, '-');
  const normalized = format.group === ' ' ? signed.replace(NO_BREAK_SPACES, ' ') : signed;
  const d = escape(format.decimal);
  const groupsOfThreeOrUngrouped = `(?:\\d{1,3}(?:${escape(format.group)}\\d{3})+|\\d+)`;
  const integer = format.group ? groupsOfThreeOrUngrouped : '\\d+';
  const ordinary = `${integer}(?:${d}\\d+)?`;
  const scientific = `\\d+(?:${d}\\d+)?${SCIENTIFIC_EXPONENT}`;
  if (!new RegExp(`^-?(?:${ordinary}|${scientific})$`).test(normalized)) return undefined;
  const plain = (format.group ? normalized.split(format.group).join('') : normalized).replace(format.decimal, '.');
  return Number(plain);
}

export function guessNumberFormat(values: string[]): NumberFormat {
  const scientific = sample(values.filter((value) => SCIENTIFIC_NUMBER.test(value.trim())));
  const ordinary = values.filter((value) => !SCIENTIFIC_NUMBER.test(value.trim()));
  const scientificRead = (_: number[], index: number) =>
    scientific.filter((value) => readNumber(value, NUMBER_FORMATS[index]) !== undefined).length;
  return (
    findFormat(ordinary, NUMBER_FORMATS, readNumber, scientificRead) ??
    findFormat(values, NUMBER_FORMATS, readNumber, () => 0) ??
    DEFAULT_NUMBER_FORMAT
  );
}

const POPULAR_DATE_FORMATS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'DD.MM.YYYY',
  'DD-MM-YYYY',
  'D MMMM YYYY',
  'DD MMMM YYYY',
  'MMMM D, YYYY',
  'MMMM DD, YYYY',
  'D MMM YYYY',
  'DD MMM YYYY',
  'MMM D, YYYY',
  'MMM DD, YYYY',
  'D/M/YYYY',
  'M/D/YYYY',
  'MM/DD/YY',
  'DD/MM/YY',
  'YYYY-MM-DDTHH:mm:ss',
  'YYYY-MM-DD HH:mm:ss',
];

const DATE_FORMATS = [...POPULAR_DATE_FORMATS, ...everyYearFirstAndYearLastLayout()];

function everyYearFirstAndYearLastLayout(): string[] {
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

export function guessDateFormat(values: string[], today: string): string {
  const parseAsWritten = (v: string, format: string) => {
    const date = dayjs(v, format, true);
    return date.isValid() ? date : undefined;
  };
  const score = (dates: dayjs.Dayjs[], index: number) => dateScore(dates, index, today);
  const readsValuesAsWritten = findFormat(values, DATE_FORMATS, parseAsWritten, score);
  return readsValuesAsWritten ?? findFormat(values, DATE_FORMATS, parseDateLenientTime, score) ?? DEFAULT_DATE_FORMAT;
}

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
    const fewestToWin = Math.max(moreThanHalf(picked.length), bestParsed);
    const parsed = parseIfMostFit(picked, format, readFn, fewestToWin);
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

function moreThanHalf(count: number): number {
  return Math.floor(count / 2) + 1;
}

function parseIfMostFit<F, T>(
  values: string[],
  format: F,
  readFn: (value: string, format: F) => T | undefined,
  fewestParsed: number,
): T[] | undefined {
  const allowedMisses = values.length - fewestParsed;
  const parsed: T[] = [];
  let misses = 0;
  for (const value of values) {
    const x = readFn(value, format);
    if (x !== undefined) parsed.push(x);
    else if (++misses > allowedMisses) return undefined;
  }
  return parsed.length >= fewestParsed ? parsed : undefined;
}

const FIRST_FORMAT_POPULARITY_SCORE = 50;
const SIGN_SCORE = 100;
const SIGN_COUNT = 3;
const ORDER_SCORE_OUTWEIGHING_ALL_SIGNS = (SIGN_COUNT + 1) * SIGN_SCORE;
const EARLIEST_LIKELY_YEAR = 2020;
const MAX_LIKELY_YEAR_SPAN = 5;

function dateScore(dates: dayjs.Dayjs[], indexInDateFormats: number, today: string): number {
  let score = Math.max(0, FIRST_FORMAT_POPULARITY_SCORE - indexInDateFormats);
  const asc = dates.every((d, i) => i === 0 || !d.isBefore(dates[i - 1]));
  const desc = dates.every((d, i) => i === 0 || !d.isAfter(dates[i - 1]));
  if (asc || desc) score += ORDER_SCORE_OUTWEIGHING_ALL_SIGNS;
  if (dates.every((d) => d.format('YYYY-MM-DD') <= today)) score += SIGN_SCORE;
  const years = dates.map((d) => d.year());
  const minYear = Math.min(...years);
  if (minYear >= EARLIEST_LIKELY_YEAR) score += SIGN_SCORE;
  if (Math.max(...years) - minYear <= MAX_LIKELY_YEAR_SPAN) score += SIGN_SCORE;
  return score;
}

const SAMPLE_FROM_EACH_END = 500;

function sample(values: string[]): string[] {
  const unique = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
  if (unique.length <= SAMPLE_FROM_EACH_END * 2) return unique;
  return [...unique.slice(0, SAMPLE_FROM_EACH_END), ...unique.slice(-SAMPLE_FROM_EACH_END)];
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
