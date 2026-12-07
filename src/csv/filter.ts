/** What the import does with the sign of the amount column. */
export type AmountSign = 'as-is' | 'absolute' | 'invert' | 'negative' | 'positive' | 'non-negative' | 'non-positive';

/** A filter on one column of the file. */
export type ColumnFilter =
  | { column: number; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: number; condition: 'contains' | 'not-contains'; text: string };

/** The rows to import and how many of the file they are. */
export type Filtered = { rows: string[][]; kept: number; total: number };

/** The most values a column may have to be filtered by a choice of them. */
export const VALUE_CHOICE_LIMIT = 50;

/**
 * A trimmed cell as a statement format reads it: a dash alone is how many statements write an empty cell.
 * @param cell - the trimmed cell.
 * @returns `''` for a dash alone (`-`, `\u2212`, an en or an em dash), else the cell.
 */
export function blankDash(cell: string): string {
  return /^[-\u2212\u2013\u2014]$/.test(cell) ? '' : cell;
}

/**
 * The distinct values of a column, for a filter that offers them as choices.
 * @param rows - the rows read, header first.
 * @param column - the index of the column.
 * @param options - `dashBlank`: a cell of a dash alone is a blank value, as a statement format reads it.
 * @returns the values, trimmed, in file order, a blank cell as `''`; null when there are more than the limit.
 */
export function distinctValues(
  rows: string[][],
  column: number,
  options: { dashBlank?: boolean } = {},
): string[] | null {
  const values = new Set<string>();
  for (const row of rows.slice(1)) {
    const cell = (row[column] ?? '').trim();
    values.add(options.dashBlank ? blankDash(cell) : cell);
    if (values.size > VALUE_CHOICE_LIMIT) return null;
  }
  return [...values];
}

/**
 * The rows that pass the amount rule and every filter, with the sign of the amount handled.
 * @param rows - the rows read, header first.
 * @param options - the column of the amount, if it has one, what to do with its sign, and the filters.
 * @returns the rows that pass, header first, how many they are, and how many data rows the file has.
 */
export function filterRows(
  rows: string[][],
  options: { amountColumn?: number; sign: AmountSign; filters: ColumnFilter[] },
): Filtered {
  const { amountColumn, sign, filters } = options;
  const [header = [], ...data] = rows;
  const kept: string[][] = [];
  for (const row of data) {
    if (!filters.every((filter) => matches(row, filter))) continue;
    const signed = amountColumn === undefined ? row : withSign(row, amountColumn, sign);
    if (signed) kept.push(signed);
  }
  return { rows: [header, ...kept], kept: kept.length, total: data.length };
}

/** Whether a row passes a filter. */
function matches(row: string[], filter: ColumnFilter): boolean {
  const cell = (row[filter.column] ?? '').trim();
  if ('values' in filter)
    return filter.values.length === 0 || filter.values.includes(cell) === (filter.condition === 'one-of');
  const text = filter.text.trim().toLowerCase();
  return text === '' || cell.toLowerCase().includes(text) === (filter.condition === 'contains');
}

/**
 * A row under an amount rule.
 * @returns the row with the sign of its amount handled; null when the rule leaves the row out.
 */
function withSign(row: string[], column: number, sign: AmountSign): string[] | null {
  const amount = signOf(row[column] ?? '');
  // A cell that is not a number is left to the import, which reports it.
  if (amount === null) return row;
  if (!passes[sign].includes(amount)) return null;
  // Turned around, a positive amount gets a minus; any other loses the one it has.
  const signed = (cell: string) =>
    sign === 'invert' && amount === 'positive' ? `-${cell.trimStart()}` : cell.replace(minus, '');
  return unsigned.includes(sign) ? row.map((cell, index) => (index === column ? signed(cell) : cell)) : row;
}

/** The minus an amount cell starts with ("-" or U+2212), with the spaces around it. */
const minus = /^\s*[-\u2212]\s*/;

type Sign = 'negative' | 'zero' | 'positive';

/** The amounts each rule lets through, by their sign. */
const passes: Record<AmountSign, Sign[]> = {
  'as-is': ['negative', 'zero', 'positive'],
  absolute: ['negative', 'zero', 'positive'],
  invert: ['negative', 'zero', 'positive'],
  negative: ['negative'],
  positive: ['positive'],
  'non-negative': ['zero', 'positive'],
  'non-positive': ['negative', 'zero'],
};

/** The rules that change the sign of the amounts they let through: all remove a minus, and `invert` also adds one. */
const unsigned: AmountSign[] = ['absolute', 'invert', 'negative', 'non-positive'];

/** The sign of an amount cell: zero without a digit from 1 to 9, negative when it starts with a minus; none without a digit. */
function signOf(cell: string): Sign | null {
  if (!/\d/.test(cell)) return null;
  if (!/[1-9]/.test(cell)) return 'zero';
  return minus.test(cell) ? 'negative' : 'positive';
}
