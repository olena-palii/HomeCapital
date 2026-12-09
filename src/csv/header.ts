/** The most rows from the top of a file among which the header row is looked for and chosen. */
export const HEADER_ROW_CHOICES = 50;

/** The cells of a row that are not empty. */
function filled(row: string[]): number {
  return row.filter((cell) => cell.trim() !== '').length;
}

/**
 * The header row of a file that may start with summary rows above its table
 * ([user-interface.md 4.5](../../docs/design/user-interface.md#file-settings)).
 * @param rows - the rows of the file as read.
 * @returns the number, from 1, of the first of the top rows with as many cells as most rows have (of two numbers of
 * cells as common, the larger) and more than half of them filled; 1 when none of the top rows has.
 */
export function detectHeaderRow(rows: string[][]): number {
  const counts = new Map<number, number>();
  for (const row of rows) counts.set(row.length, (counts.get(row.length) ?? 0) + 1);
  let common = 0;
  let most = 0;
  for (const [cells, count] of counts)
    if (count > most || (count === most && cells > common)) {
      common = cells;
      most = count;
    }
  return (
    rows.slice(0, HEADER_ROW_CHOICES).findIndex((row) => row.length === common && filled(row) * 2 > row.length) + 1 || 1
  );
}
