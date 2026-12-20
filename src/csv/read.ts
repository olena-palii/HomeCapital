import Papa from 'papaparse';
import { detectEncoding, hasByteOrderMark } from './encoding';
import { detectHeaderRow, HEADER_ROW_CHOICES } from './header';
import { detectSeparator } from './separator';
import type { CsvSettings } from './types';

export function readCsv(
  bytes: Uint8Array,
  passed: Partial<CsvSettings> = {},
): { rows: string[][]; settings: CsvSettings; lead: string[][] } {
  const encoding = passed.encoding ?? detectEncoding(bytes);
  const withoutByteOrderMark = hasByteOrderMark(bytes) ? bytes.subarray(3) : bytes;
  const text = new TextDecoder(encoding).decode(withoutByteOrderMark);
  const separator = passed.separator ?? detectSeparator(text);
  const all = Papa.parse<string[]>(text, { delimiter: separator, skipEmptyLines: true }).data;
  const headerRow = passed.headerRow ?? detectHeaderRow(all);
  const [header, ...rest] = all.slice(headerRow - 1);
  return {
    rows: header ? [uniqueHeaders(header), ...rest] : [],
    settings: { separator, encoding, headerRow },
    lead: all.slice(0, HEADER_ROW_CHOICES),
  };
}

export function uniqueHeaders(header: string[]): string[] {
  const used = new Set<string>();
  return header.map((cell, index) => {
    const columnNumber = index + 1;
    const name = cell.trim() || `Column ${columnNumber}`;
    let unique = name;
    for (let count = 2; used.has(unique.toLowerCase()); count++) unique = `${name} (${count})`;
    used.add(unique.toLowerCase());
    return unique;
  });
}
