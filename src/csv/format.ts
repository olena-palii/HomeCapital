import { blankDash, signedRow } from './filter';
import type { AmountSign } from './filter';
import { HEADER_ROW_CHOICES } from './header';
import { uniqueHeaders } from './read';

/** A filter on a column, named by its header. A blank cell is `''`; a cell of a dash alone is blank. */
export type FormatFilter =
  | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: string; condition: 'contains' | 'not-contains'; text: string };

/**
 * Who paid the commission an amount includes: the account of the row, or the other side of it, such as the bank account
 * of a withdrawal whose row also writes the cash.
 */
export type CommissionPayer = 'this-account' | 'other-side';

/** One named reading of a file: the rows it takes and how they are mapped. */
export type FormatStep = {
  name: string;
  /** The rows the step takes; none takes every row. */
  filters: FormatFilter[];
  /** Header -> field key of a transaction, the account number included. */
  columns: Record<string, string>;
  /** Values set by hand, by field: a currency, a direction, an account. */
  fixed: Record<string, string>;
  /** What the step does with the sign of the amount: `AmountSign` of the wizard. */
  sign: AmountSign;
  /** The amount of a row includes its commission, which the import takes out; absent is false. */
  amount_includes_commission?: boolean;
  /** Who paid that commission; absent is the account of the row. */
  commission_paid_by?: CommissionPayer;
};

/** Which end of a file holds its oldest row; `auto` reads it from the dates of the first and the last row. */
export type RowOrder = 'auto' | 'oldest-first' | 'newest-first';

/** How the files of one kind of one institution are read. */
export type StatementFormat = {
  name: string;
  institution_id: number;
  /** The account of the file, as the account field holds it; none while the rows name their accounts. */
  account?: string;
  /** The card of the file, a card of its account, as the account field holds it; none without one. */
  card?: string;
  /** The header names of the table, as the file the format was made from has them. */
  header: string[];
  steps: FormatStep[];
  /** The zone the files write their dates and times in, a name of the catalog; `UTC` when not given. */
  time_zone?: string;
  /** Which end of the files holds their oldest row; `auto` when not given. */
  row_order?: RowOrder;
};

/** A format as it is stored. */
export type StoredFormat = StatementFormat & { id: number; last_used_at: number | null };

/**
 * The formats whose every assigned column and every column their steps filter by are in a header row of the file; a
 * format with no assigned column fits none.
 * @param lead - the top rows of the file as they are.
 * @param formats - every stored format.
 * @returns each fitting format with the number, from 1, of its header row, the one used last first.
 */
export function fittingFormats(
  lead: string[][],
  formats: StoredFormat[],
): { format: StoredFormat; headerRow: number }[] {
  const fitting = formats.flatMap((format) => {
    // The columns its steps map; a format that reads no column tells nothing of a file.
    const assigned = format.steps.flatMap((each) => Object.keys(each.columns));
    if (assigned.length === 0) return [];
    // A header row also has every column its steps filter by.
    const used = [...new Set([...assigned, ...format.steps.flatMap((each) => each.filters.map((f) => f.column))])];
    const index = lead
      .slice(0, HEADER_ROW_CHOICES)
      // A row is read as `readCsv` names the headers of the table, so `Amount (2)` and `Column 2` are found.
      .findIndex((row) => used.every((name) => columnIndex(uniqueHeaders(row), name) !== -1));
    return index === -1 ? [] : [{ format, headerRow: index + 1 }];
  });
  // A format never used goes after every used one.
  const used = ({ format }: { format: StoredFormat }) => format.last_used_at ?? -1;
  return fitting.sort((a, b) => used(b) - used(a));
}

/** The values set by hand that are not blank. */
const given = (fixed: Record<string, string>) =>
  Object.fromEntries(Object.entries(fixed).filter(([, value]) => value.trim() !== ''));

/** A header name as formats compare it: without text in round brackets and surrounding spaces, in lower case. */
const bare = (name: string) =>
  name
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toLowerCase();

/**
 * The column of a header that a format names.
 * @param header - the header row of a file.
 * @param name - the header name of the format.
 * @returns the index of the column; -1 when the header has none.
 */
export function columnIndex(header: string[], name: string): number {
  const same = header.flatMap((cell, index) => (bare(cell) === bare(name) ? [index] : []));
  if (same.length === 1) return same[0];
  // Headers that differ only in their brackets, such as a repeat "Amount (2)", are told apart by the whole name.
  const whole = (cell: string) => cell.trim().toLowerCase();
  return same.find((index) => whole(header[index]) === whole(name)) ?? -1;
}

/** The rows a step takes, ready for the import. */
export type StepRows = {
  name: string;
  /** Header first; the rows the step takes, with the sign of the amount handled and the values set by hand as columns. */
  rows: string[][];
  /** Header of the file -> field key. */
  columns: Record<string, string>;
  /** The amount of a row includes its commission, which the import takes out; absent is false. */
  amount_includes_commission?: boolean;
  /** Who paid that commission; absent is the account of the row. */
  commission_paid_by?: CommissionPayer;
  /** The number in the file of each row the step takes, 1 for the first row after the header. */
  positions: number[];
};

/** The field keys a format reads in a special way: the amount, for its sign, and the currency. */
export type FormatKeys = { amount: string; currency: string };

/**
 * Reads a file by a format.
 * @param rows - the rows of the file from its header row on, header first.
 * @param format - the format.
 * @param keys - the field keys of the amount and the currency.
 * @returns the rows of each step, and `untaken`: the rows no step imports, header first.
 */
export function applyFormat(
  rows: string[][],
  format: StatementFormat,
  keys: FormatKeys,
): { steps: StepRows[]; untaken: string[][] } {
  const [header = []] = rows;
  const read = takenRows(rows, format, keys);
  const taken = new Set(read.flatMap(({ kept }) => kept.map(({ row }) => row)));
  const steps = read.map(({ step: each, amountColumn, kept }) => {
    /** The currency the header of the amount names in its brackets, as a value set by hand. */
    const headerCurrency = (): Record<string, string> => {
      const code =
        amountColumn === undefined ? undefined : /\(\s*([A-Za-z]{3})\s*\)/.exec(header[amountColumn] ?? '')?.[1];
      return code ? { [keys.currency]: code.toUpperCase() } : {};
    };
    const columns = Object.fromEntries(
      Object.entries(each.columns).flatMap(([name, key]) => {
        const index = columnIndex(header, name);
        return index === -1 ? [] : [[header[index], key]];
      }),
    );
    const signed = kept.map(({ signed: row }) => row);
    return {
      name: each.name,
      positions: kept.map(({ number }) => number),
      ...withFixed([header, ...signed], columns, { ...headerCurrency(), ...given(each.fixed) }),
      ...(each.amount_includes_commission ? { amount_includes_commission: true } : {}),
      ...(each.amount_includes_commission && each.commission_paid_by === 'other-side'
        ? { commission_paid_by: each.commission_paid_by }
        : {}),
    };
  });
  return { steps, untaken: [header, ...rows.slice(1).filter((row) => !taken.has(row))] };
}

/**
 * How many rows of a file each step of a format takes, and how many of them another step takes too.
 * @param rows - the rows of the file from its header row on, header first.
 * @returns the counts of each step, in the order of the steps.
 */
export function stepCounts(
  rows: string[][],
  format: StatementFormat,
  keys: FormatKeys,
): { rows: number; overlap: number }[] {
  const read = takenRows(rows, format, keys).map(({ kept }) => new Set(kept.map(({ row }) => row)));
  return read.map((own, index) => {
    const others = read.filter((_, at) => at !== index);
    const overlap = [...own].filter((row) => others.some((other) => other.has(row))).length;
    return { rows: own.size, overlap };
  });
}

/** The rows of the file each step takes, as they are and with the sign of the amount handled. */
function takenRows(rows: string[][], format: StatementFormat, keys: FormatKeys) {
  const [header = [], ...data] = rows;
  const takes = (filters: FormatFilter[]) => (row: string[]) => filters.every((filter) => passes(header, row, filter));
  return format.steps.map((step) => {
    const amount = Object.entries(step.columns).find(([, key]) => key === keys.amount)?.[0];
    const amountColumn = amount === undefined ? undefined : columnIndex(header, amount);
    const keeps = takes(step.filters);
    const kept = data.flatMap((row, at) => {
      if (!keeps(row)) return [];
      // The sign rule of the wizard, row by row: a row it leaves out is not taken by the step.
      const signed = amountColumn === undefined ? row : signedRow(row, amountColumn, step.sign);
      return signed ? [{ row, signed, number: at + 1 }] : [];
    });
    return { step, amountColumn, kept };
  });
}

/** Whether a row passes a filter of a format. */
function passes(header: string[], row: string[], filter: FormatFilter): boolean {
  const cell = blankDash((row[columnIndex(header, filter.column)] ?? '').trim());
  if ('values' in filter)
    return filter.values.length === 0 || filter.values.includes(cell) === (filter.condition === 'one-of');
  const text = filter.text.trim().toLowerCase();
  return text === '' || cell.toLowerCase().includes(text) === (filter.condition === 'contains');
}

/**
 * The rows of a step with a column for each value set by hand, headed by its field key, with a number when the file
 * already has that header; a field with a column of the file keeps the column.
 */
function withFixed(
  rows: string[][],
  mapped: Record<string, string>,
  fixed: Record<string, string>,
): { rows: string[][]; columns: Record<string, string> } {
  const [header = [], ...data] = rows;
  const columns = { ...mapped };
  const used = new Set(header.map((name) => name.toLowerCase()));
  const added = Object.entries(fixed)
    .map(([key, value]) => ({ key, value: value.trim() }))
    .filter(({ key, value }) => value !== '' && !Object.values(mapped).includes(key))
    .map(({ key, value }) => {
      let name = key;
      for (let count = 2; used.has(name.toLowerCase()); count++) name = `${key} (${count})`;
      used.add(name.toLowerCase());
      columns[name] = key;
      return { name, value };
    });
  if (added.length === 0) return { rows, columns };
  return {
    rows: [
      [...header, ...added.map(({ name }) => name)],
      ...data.map((row) => [...header.map((_, i) => row[i] ?? ''), ...added.map(({ value }) => value)]),
    ],
    columns,
  };
}
