import Papa from 'papaparse';
import { detectHeaderRow, HEADER_ROW_CHOICES } from './header';
import type { Separator } from './types';

/** Separators in the order that wins a tie. */
export const separators: Separator[] = [',', ';', '\t', '|'];

/** The header and this many rows after it are compared. */
const rowsCompared = 10;

/**
 * How well a separator splits the text: the number of the rows after the header with as many cells as it. The header
 * is looked for among the top rows, below a summary of the statement.
 * @returns -1 when the header is one cell, so the separator does not occur in it.
 */
function score(text: string, separator: Separator): number {
  const parsed = Papa.parse<string[]>(text, {
    delimiter: separator,
    preview: HEADER_ROW_CHOICES + rowsCompared,
    skipEmptyLines: true,
  });
  const [header = [], ...rows] = parsed.data.slice(detectHeaderRow(parsed.data) - 1);
  if (header.length < 2) return -1;
  return rows.slice(0, rowsCompared).filter((row) => row.length === header.length).length;
}

/**
 * The separator of a file ([user-interface.md 4.5](../../docs/design/user-interface.md#file-settings)).
 * @param text - the decoded file.
 * @returns the separator that splits the most of the rows after the header like it; a tie goes to `,` `;` Tab `|`,
 * and `,` when none splits the header.
 */
export function detectSeparator(text: string): Separator {
  const scores = separators.map((separator) => score(text, separator));
  const best = Math.max(...scores);
  return best < 0 ? ',' : separators[scores.indexOf(best)];
}
