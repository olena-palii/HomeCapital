import Papa from 'papaparse';
import type { Separator } from './types';

/** Separators in the order that wins a tie. */
export const separators: Separator[] = [',', ';', '\t', '|'];

/** The header and this many rows after it are compared. */
const rowsCompared = 10;

/**
 * How well a separator splits the text: the number of the first rows with as many cells as the header.
 * @returns -1 when the header is one cell, so the separator does not occur in it.
 */
function score(text: string, separator: Separator): number {
  const parsed = Papa.parse<string[]>(text, { delimiter: separator, preview: rowsCompared + 1, skipEmptyLines: true });
  const [header = [], ...rows] = parsed.data;
  if (header.length < 2) return -1;
  return rows.filter((row) => row.length === header.length).length;
}

/**
 * The separator of a file ([user-interface.md 4.5](../../docs/design/user-interface.md#step-2-map)).
 * @param text - the decoded file.
 * @returns the separator that splits the most of the first rows like the header; a tie goes to `,` `;` Tab `|`,
 * and `,` when none splits the header.
 */
export function detectSeparator(text: string): Separator {
  const scores = separators.map((separator) => score(text, separator));
  const best = Math.max(...scores);
  return best < 0 ? ',' : separators[scores.indexOf(best)];
}
