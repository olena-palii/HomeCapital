import Papa from 'papaparse';
import { detectEncoding, hasByteOrderMark } from './encoding';
import { detectSeparator } from './separator';
import type { CsvSettings } from './types';

/**
 * Decodes and parses the bytes of a CSV file.
 * @param bytes - the file as read.
 * @param passed - settings to read with as they are; the ones left out are detected.
 * @returns the rows, header first, and the settings they were read with.
 */
export function readCsv(
  bytes: Uint8Array,
  passed: Partial<CsvSettings> = {},
): { rows: string[][]; settings: CsvSettings } {
  const encoding = passed.encoding ?? detectEncoding(bytes);
  // The mark is not text in any encoding: a Windows one would read it as letters, such as "п»ї" before the first header.
  const text = new TextDecoder(encoding).decode(hasByteOrderMark(bytes) ? bytes.subarray(3) : bytes);
  const settings: CsvSettings = { separator: passed.separator ?? detectSeparator(text), encoding };
  const [header, ...rest] = Papa.parse<string[]>(text, { delimiter: settings.separator, skipEmptyLines: true }).data;
  return { rows: header ? [uniqueHeaders(header), ...rest] : [], settings };
}

/**
 * Headers the backend can map one by one: trimmed, `Column {N}` for an empty one (1-based), and `Name (2)`,
 * `Name (3)` for repeats, ignoring case; a repeat skips a number the file already has as a header.
 */
function uniqueHeaders(header: string[]): string[] {
  const used = new Set<string>();
  return header.map((cell, index) => {
    const name = cell.trim() || `Column ${index + 1}`;
    let unique = name;
    for (let count = 2; used.has(unique.toLowerCase()); count++) unique = `${name} (${count})`;
    used.add(unique.toLowerCase());
    return unique;
  });
}
