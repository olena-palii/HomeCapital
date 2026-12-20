export const HEADER_ROW_CHOICES = 50;

const FIRST_ROW = 1;

function filledCells(row: string[]): number {
  return row.filter((cell) => cell.trim() !== '').length;
}

export function detectHeaderRow(rows: string[][]): number {
  const counts = new Map<number, number>();
  for (const row of rows) counts.set(row.length, (counts.get(row.length) ?? 0) + 1);
  let commonCellCount = 0;
  let most = 0;
  for (const [cells, count] of counts)
    if (count > most || (count === most && cells > commonCellCount)) {
      commonCellCount = cells;
      most = count;
    }
  return (
    rows
      .slice(0, HEADER_ROW_CHOICES)
      .findIndex((row) => row.length === commonCellCount && filledCells(row) * 2 > row.length) + 1 || FIRST_ROW
  );
}
