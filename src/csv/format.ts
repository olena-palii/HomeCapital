import { blankDash, productSign, signChange, signedRow, takesSign } from './filter';
import type { AmountSign, SignChange } from './filter';
import { HEADER_ROW_CHOICES } from './header';
import { uniqueHeaders } from './read';

export type FormatFilter =
  | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: string; condition: 'contains' | 'not-contains'; text: string };

export type CommissionPayer = 'this-account' | 'other-side';

type HeaderToFieldKey = Record<string, string>;

type FieldKeyToValue = Record<string, string>;

type CommissionFields = {
  amount_includes_commission?: boolean;
  commission_paid_by?: CommissionPayer;
};

export type Calculation = { multiply: string[]; divide?: string };

export type Calculations = Partial<Record<string, Calculation>>;

const calculationColumns = ({ multiply, divide }: Calculation): string[] => [
  ...multiply,
  ...(divide === undefined ? [] : [divide]),
];

const calculatedColumns = (calculated: Calculations = {}): string[] =>
  Object.values(calculated).flatMap((each) => (each ? calculationColumns(each) : []));

export type FormatStep = {
  name: string;
  filters: FormatFilter[];
  columns: HeaderToFieldKey;
  fixed: FieldKeyToValue;
  sign: AmountSign;
  calculated?: Calculations;
} & CommissionFields;

export type RowOrder = 'auto' | 'oldest-first' | 'newest-first';

type TimeZoneName = string;

export type StatementFormat = {
  name: string;
  institution_id: number;
  account?: string;
  card?: string;
  header: string[];
  steps: FormatStep[];
  time_zone?: TimeZoneName;
  row_order?: RowOrder;
};

export type StoredFormat = StatementFormat & { id: number; last_used_at: number | null };

export function fittingFormats(
  lead: string[][],
  formats: StoredFormat[],
): { format: StoredFormat; headerRow: number }[] {
  const fitting = formats.flatMap((format) => {
    const assigned = format.steps.flatMap((each) => [
      ...Object.keys(each.columns),
      ...calculatedColumns(each.calculated),
    ]);
    if (assigned.length === 0) return [];
    const filtered = format.steps.flatMap((each) => each.filters.map((f) => f.column));
    const used = [...new Set([...assigned, ...filtered])];
    const index = lead
      .slice(0, HEADER_ROW_CHOICES)
      .findIndex((row) => used.every((name) => columnIndex(uniqueHeaders(row), name) !== NO_COLUMN));
    return index === -1 ? [] : [{ format, headerRow: index + 1 }];
  });
  const NEVER_USED_GOES_LAST = -1;
  const lastUsed = ({ format }: { format: StoredFormat }) => format.last_used_at ?? NEVER_USED_GOES_LAST;
  return fitting.sort((a, b) => lastUsed(b) - lastUsed(a));
}

const notBlank = (fixed: FieldKeyToValue) =>
  Object.fromEntries(Object.entries(fixed).filter(([, value]) => value.trim() !== ''));

const withoutBrackets = (name: string) =>
  name
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toLowerCase();

const NO_COLUMN = -1;

export function columnIndex(header: string[], name: string): number {
  const same = header.flatMap((cell, index) => (withoutBrackets(cell) === withoutBrackets(name) ? [index] : []));
  if (same.length === 1) return same[0];
  const whole = (cell: string) => cell.trim().toLowerCase();
  return same.find((index) => whole(header[index]) === whole(name)) ?? NO_COLUMN;
}

type HeaderFirst = string[][];

type RowNumberAfterHeaderFromOne = number;

export type StepRows = {
  name: string;
  rows: HeaderFirst;
  columns: HeaderToFieldKey;
  positions: RowNumberAfterHeaderFromOne[];
  calculated?: Record<string, Calculation & { sign?: SignChange }>;
} & CommissionFields;

export type FormatKeys = { amount: string; currency: string };

export function applyFormat(
  rows: string[][],
  format: StatementFormat,
  keys: FormatKeys,
): { steps: StepRows[]; untaken: HeaderFirst } {
  const [header = []] = rows;
  const read = takenRows(rows, format, keys);
  const taken = new Set(read.flatMap(({ kept }) => kept.map(({ row }) => row)));
  const steps = read.map(({ step: each, amountColumn, kept }) => {
    const currencyInAmountHeader = (): FieldKeyToValue => {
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
      ...withFixedValuesAsColumns([header, ...signed], columns, {
        ...currencyInAmountHeader(),
        ...notBlank(each.fixed),
      }),
      ...calculatedOfHeader(each, header, keys),
      ...(each.amount_includes_commission ? { amount_includes_commission: true } : {}),
      ...(each.amount_includes_commission && each.commission_paid_by === 'other-side'
        ? { commission_paid_by: each.commission_paid_by }
        : {}),
    };
  });
  return { steps, untaken: [header, ...rows.slice(1).filter((row) => !taken.has(row))] };
}

function calculatedOfHeader(step: FormatStep, header: string[], keys: FormatKeys): Pick<StepRows, 'calculated'> {
  const calculations = Object.entries(step.calculated ?? {}).flatMap(([key, each]) => (each ? [{ key, each }] : []));
  if (calculations.length === 0) return {};
  const ofFile = (name: string) => header[columnIndex(header, name)] ?? name;
  const change = signChange(step.sign);
  return {
    calculated: Object.fromEntries(
      calculations.map(({ key, each }) => [
        key,
        {
          multiply: each.multiply.map(ofFile),
          ...(each.divide === undefined ? {} : { divide: ofFile(each.divide) }),
          ...(key === keys.amount && change ? { sign: change } : {}),
        },
      ]),
    ),
  };
}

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

function takenRows(rows: string[][], format: StatementFormat, keys: FormatKeys) {
  const [header = [], ...data] = rows;
  const takes = (filters: FormatFilter[]) => (row: string[]) => filters.every((filter) => passes(header, row, filter));
  return format.steps.map((step) => {
    const amount = Object.entries(step.columns).find(([, key]) => key === keys.amount)?.[0];
    const amountColumn = amount === undefined ? undefined : columnIndex(header, amount);
    const calculation = step.calculated?.[keys.amount];
    const cellOf = (row: string[], name: string) => row[columnIndex(header, name)] ?? '';
    const rowOfCalculatedAmount = ({ multiply, divide }: Calculation, row: string[]) => {
      const amountSign = productSign(
        multiply.map((name) => cellOf(row, name)),
        divide === undefined ? undefined : cellOf(row, divide),
      );
      return takesSign(step.sign, amountSign) ? row : null;
    };
    const signedOf = (row: string[]) => {
      if (calculation) return rowOfCalculatedAmount(calculation, row);
      return amountColumn === undefined ? row : signedRow(row, amountColumn, step.sign);
    };
    const keeps = takes(step.filters);
    const kept = data.flatMap((row, at) => {
      if (!keeps(row)) return [];
      const signed = signedOf(row);
      return signed ? [{ row, signed, number: at + 1 }] : [];
    });
    return { step, amountColumn, kept };
  });
}

function passes(header: string[], row: string[], filter: FormatFilter): boolean {
  const cell = blankDash((row[columnIndex(header, filter.column)] ?? '').trim());
  if ('values' in filter)
    return filter.values.length === 0 || filter.values.includes(cell) === (filter.condition === 'one-of');
  const text = filter.text.trim().toLowerCase();
  return text === '' || cell.toLowerCase().includes(text) === (filter.condition === 'contains');
}

function withFixedValuesAsColumns(
  rows: HeaderFirst,
  mapped: HeaderToFieldKey,
  fixed: FieldKeyToValue,
): { rows: HeaderFirst; columns: HeaderToFieldKey } {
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
