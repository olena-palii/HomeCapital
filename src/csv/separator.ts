import Papa from 'papaparse';
import { detectHeaderRow, HEADER_ROW_CHOICES } from './header';
import type { Separator } from './types';

export const separators: Separator[] = [',', ';', '\t', '|'];

const ROWS_COMPARED_AFTER_HEADER = 10;

const HEADER_NOT_SPLIT = -1;

function rowsSplitLikeHeader(text: string, separator: Separator): number {
  const parsed = Papa.parse<string[]>(text, {
    delimiter: separator,
    preview: HEADER_ROW_CHOICES + ROWS_COMPARED_AFTER_HEADER,
    skipEmptyLines: true,
  });
  const [header = [], ...rows] = parsed.data.slice(detectHeaderRow(parsed.data) - 1);
  if (header.length < 2) return HEADER_NOT_SPLIT;
  return rows.slice(0, ROWS_COMPARED_AFTER_HEADER).filter((row) => row.length === header.length).length;
}

export function detectSeparator(text: string): Separator {
  const scores = separators.map((separator) => rowsSplitLikeHeader(text, separator));
  const best = Math.max(...scores);
  return best === HEADER_NOT_SPLIT ? ',' : separators[scores.indexOf(best)];
}
