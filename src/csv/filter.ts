export type AmountSign = 'as-is' | 'absolute' | 'invert' | 'negative' | 'positive' | 'non-negative' | 'non-positive';

export type ColumnFilter =
  | { column: number; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: number; condition: 'contains' | 'not-contains'; text: string };

export const VALUE_CHOICE_LIMIT = 50;

const DASH_ALONE_WRITTEN_FOR_EMPTY = /^[-\u2212\u2013\u2014]$/;

export function blankDash(cell: string): string {
  return DASH_ALONE_WRITTEN_FOR_EMPTY.test(cell) ? '' : cell;
}

export function distinctValues(
  rows: string[][],
  column: number,
  options: { dashBlank?: boolean } = {},
): string[] | null {
  const values = new Set<string>();
  const [, ...dataRows] = rows;
  for (const row of dataRows) {
    const cell = (row[column] ?? '').trim();
    values.add(options.dashBlank ? blankDash(cell) : cell);
    if (values.size > VALUE_CHOICE_LIMIT) return null;
  }
  return [...values];
}

export function productSign(multiplied: string[], divisor?: string): Sign | null {
  const signs = [...multiplied, ...(divisor === undefined ? [] : [divisor])].map(signOf);
  if (signs.length === 0 || signs.includes(null)) return null;
  if (divisor !== undefined && signOf(divisor) === 'zero') return null;
  if (signs.includes('zero')) return 'zero';
  return signs.filter((each) => each === 'negative').length % 2 === 1 ? 'negative' : 'positive';
}

export function takesSign(sign: AmountSign, amount: Sign | null): boolean {
  const leftForImportToReport = amount === null;
  return leftForImportToReport || passes[sign].includes(amount);
}

export function signChange(sign: AmountSign): SignChange | undefined {
  if (sign === 'invert') return 'invert';
  return unsigned.includes(sign) ? 'absolute' : undefined;
}

export function signedRow(row: string[], column: number, sign: AmountSign): string[] | null {
  const amount = signOf(row[column] ?? '');
  const leftForImportToReport = amount === null;
  if (leftForImportToReport) return row;
  if (!passes[sign].includes(amount)) return null;
  const signed = (cell: string) =>
    sign === 'invert' && amount === 'positive' ? `-${cell.trimStart()}` : cell.replace(minus, '');
  return unsigned.includes(sign) ? row.map((cell, index) => (index === column ? signed(cell) : cell)) : row;
}

const minus = /^\s*[-\u2212]\s*/;

type Sign = 'negative' | 'zero' | 'positive';

export type SignChange = 'invert' | 'absolute';

const passes: Record<AmountSign, Sign[]> = {
  'as-is': ['negative', 'zero', 'positive'],
  absolute: ['negative', 'zero', 'positive'],
  invert: ['negative', 'zero', 'positive'],
  negative: ['negative'],
  positive: ['positive'],
  'non-negative': ['zero', 'positive'],
  'non-positive': ['negative', 'zero'],
};

const unsigned: AmountSign[] = ['absolute', 'invert', 'negative', 'non-positive'];

const scientificExponent = /(\d)[eE][+-]?\d+\s*$/;

function signOf(cell: string): Sign | null {
  if (!/\d/.test(cell)) return null;
  if (!/[1-9]/.test(cell.replace(scientificExponent, '$1'))) return 'zero';
  return minus.test(cell) ? 'negative' : 'positive';
}
