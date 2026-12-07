import Papa from 'papaparse';
import { detectEncoding, hasByteOrderMark } from './encoding';
import { detectHeaderRow, HEADER_ROW_CHOICES } from './header';
import { detectSeparator } from './separator';
import type { CsvSettings } from './types';

/**
 * Decodes and parses the bytes of a CSV file.
 * @param bytes - the file as read.
 * @param passed - settings to read with as they are; the ones left out are detected.
 * @returns the rows from the header row on, the settings they were read with, and `lead`: the top rows of the file as
 * they are, among which the header row is chosen.
 */
export function readCsv(
  bytes: Uint8Array,
  passed: Partial<CsvSettings> = {},
): { rows: string[][]; settings: CsvSettings; lead: string[][] } {
  const encoding = passed.encoding ?? detectEncoding(bytes);
  // The mark is not text in any encoding: a Windows one would read it as letters, such as "п»ї" before the first header.
  const text = new TextDecoder(encoding).decode(hasByteOrderMark(bytes) ? bytes.subarray(3) : bytes);
  const separator = passed.separator ?? detectSeparator(text);
  const all = Papa.parse<string[]>(text, { delimiter: separator, skipEmptyLines: true }).data;
  const headerRow = passed.headerRow ?? detectHeaderRow(all);
  // The rows above the header are a summary of the statement, not rows of its table.
  const [header, ...rest] = all.slice(headerRow - 1);
  return {
    rows: header ? [uniqueHeaders(header), ...rest] : [],
    settings: { separator, encoding, headerRow },
    lead: all.slice(0, HEADER_ROW_CHOICES),
  };
}

/**
 * Headers the backend can map one by one: trimmed, `Column {N}` for an empty one (1-based), and `Name (2)`,
 * `Name (3)` for repeats, ignoring case; a repeat skips a number the file already has as a header.
 */
export function uniqueHeaders(header: string[]): string[] {
  const used = new Set<string>();
  return header.map((cell, index) => {
    const name = cell.trim() || `Column ${index + 1}`;
    let unique = name;
    for (let count = 2; used.has(unique.toLowerCase()); count++) unique = `${name} (${count})`;
    used.add(unique.toLowerCase());
    return unique;
  });
}
