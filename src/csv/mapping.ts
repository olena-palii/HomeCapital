/** A field a file column can be imported into. */
export type ImportField = {
  key: string;
  label: string;
  required: boolean;
  /** Other headers the field is mapped from when no column has its key or label, for example "Amount". */
  aliases?: string[];
};

/** Column index -> field key; a column left out is not imported. */
export type Mapping = Record<number, string>;

/**
 * Maps each column whose header is the key or the label of a field, ignoring case; a field already mapped to an
 * earlier column is left to that one. A field still unmapped then takes the first column left whose header is one
 * of its aliases.
 * @param header - the file's header row.
 * @param fields - the importable fields.
 * @returns the mapping.
 */
export function autoMap(header: string[], fields: ImportField[]): Mapping {
  const mapping: Mapping = {};
  const used = new Set<string>();
  const lower = header.map((name) => name.toLowerCase());
  lower.forEach((name, index) => {
    const field = fields.find((f) => f.key.toLowerCase() === name || f.label.toLowerCase() === name);
    if (!field || used.has(field.key)) return;
    mapping[index] = field.key;
    used.add(field.key);
  });
  for (const field of fields) {
    if (used.has(field.key) || !field.aliases) continue;
    const aliases = field.aliases.map((alias) => alias.toLowerCase());
    const index = lower.findIndex((name, i) => mapping[i] === undefined && aliases.includes(name));
    if (index === -1) continue;
    mapping[index] = field.key;
    used.add(field.key);
  }
  return mapping;
}

/** Field key -> the value every row gets for a field set by hand, in place of a file column; blank while not typed. */
export type FixedValues = Record<string, string>;

/**
 * The fields that take a value set by hand: those with a value that is not blank.
 * @returns their keys and trimmed values, in field order.
 */
export function fixedFields(fixed: FixedValues, fields: ImportField[]): { field: ImportField; value: string }[] {
  return fields.map((field) => ({ field, value: (fixed[field.key] ?? '').trim() })).filter(({ value }) => value !== '');
}

/**
 * The required fields with no column mapped to them and no value set by hand.
 * @returns them in field order; empty when every required field has a column or a value.
 */
export function missingRequired(mapping: Mapping, fields: ImportField[], fixed: FixedValues = {}): ImportField[] {
  const mapped = new Set(Object.values(mapping));
  const set = new Set(fixedFields(fixed, fields).map(({ field }) => field.key));
  return fields.filter((field) => field.required && !mapped.has(field.key) && !set.has(field.key));
}

/** Fields of which at least one has to take a column or a value, such as the parts that name an account. */
export type FieldGroup = {
  /** What the fields name, in the message: "account" gives "at least one account field". */
  name: string;
  /** Field keys. */
  fields: string[];
};

/**
 * The groups none of whose fields has a column mapped to it or a value set by hand.
 * @returns them in the given order, each with its fields in field order; empty when every group has one.
 */
export function missingGroups(
  mapping: Mapping,
  fields: ImportField[],
  groups: FieldGroup[] = [],
  fixed: FixedValues = {},
): { name: string; fields: ImportField[] }[] {
  const given = new Set([...Object.values(mapping), ...fixedFields(fixed, fields).map(({ field }) => field.key)]);
  return groups
    .filter((group) => !group.fields.some((key) => given.has(key)))
    .map((group) => ({ name: group.name, fields: fields.filter((field) => group.fields.includes(field.key)) }));
}

/**
 * The rows and the backend mapping of an import: the file's rows, plus one column per field set by hand that holds
 * its value in every row.
 * @param rows - the rows read, header first.
 * @param mapping - column index -> field key.
 * @param fields - the importable fields.
 * @param fixed - the values set by hand.
 * @returns the rows to import and the mapping header -> field key. A column added for a value is headed by the label
 * of its field, with a number when the file already has that header.
 */
export function importInput(
  rows: string[][],
  mapping: Mapping,
  fields: ImportField[],
  fixed: FixedValues = {},
): { rows: string[][]; columns: Record<string, string> } {
  const [header = [], ...data] = rows;
  const columns: Record<string, string> = Object.fromEntries(
    Object.entries(mapping).map(([index, key]) => [header[Number(index)], key]),
  );
  // A field takes its column or its value, never both.
  const set = fixedFields(fixed, fields).filter(({ field }) => !Object.values(mapping).includes(field.key));
  if (set.length === 0) return { rows, columns };
  const used = new Set(header.map((name) => name.toLowerCase()));
  const added = set.map(({ field, value }) => {
    let name = field.label;
    for (let count = 2; used.has(name.toLowerCase()); count++) name = `${field.label} (${count})`;
    used.add(name.toLowerCase());
    columns[name] = field.key;
    return { name, value };
  });
  const values = added.map(({ value }) => value);
  return {
    rows: [
      [...header, ...added.map(({ name }) => name)],
      // A row shorter than the header is filled, so each value stays under its own header.
      ...data.map((row) => [...header.map((_, i) => row[i] ?? ''), ...values]),
    ],
    columns,
  };
}

/** A way to map a file: the fields it shows, and what makes its mapping complete. */
export type ImportMode = {
  key: string;
  /** Its name on the toggle: "One side". */
  label: string;
  /** Keys of the fields shown first, in field order. */
  fields: string[];
  /** Fields shown after them under a heading each, such as the fields of the sent side under "Sent". */
  sections?: { name: string; fields: string[] }[];
  /**
   * Ways to complete the mapping: it is complete when every group of one of them has a field with a column or a
   * value set by hand.
   */
  needs: FieldGroup[][];
  /** What Map asks while the mapping is not complete, in place of "Please map: account, date". */
  message?: string;
  /** Pairs of fields whose columns and values set by hand Swap exchanges; a mode without them has no Swap. */
  swap?: [string, string][];
};

/** The keys of every field a mode shows, its sections included. */
export function modeFields(mode: ImportMode): string[] {
  return [...mode.fields, ...(mode.sections ?? []).flatMap((section) => section.fields)];
}

/**
 * What a mode still needs: the groups of the way closest to complete that have no field given, the first way of
 * those as close.
 * @returns the names of those groups, in the order of the way; empty when one way is complete.
 */
export function missingNeeds(
  mapping: Mapping,
  fields: ImportField[],
  mode: ImportMode,
  fixed: FixedValues = {},
): string[] {
  const ways = mode.needs.map((groups) => missingGroups(mapping, fields, groups, fixed).map((group) => group.name));
  if (ways.length === 0) return [];
  return ways.reduce((closest, way) => (way.length < closest.length ? way : closest));
}

/**
 * The mode a file opens in: the one under which the most of its columns are mapped, the first of those as many.
 * @returns the mode and its mapping.
 */
export function pickMode(
  header: string[],
  fields: ImportField[],
  modes: ImportMode[],
): { mode: ImportMode; mapping: Mapping } {
  const mapped = modes.map((mode) => ({ mode, mapping: autoMapMode(header, fields, mode) }));
  return mapped.reduce((best, next) =>
    Object.keys(next.mapping).length > Object.keys(best.mapping).length ? next : best,
  );
}

/** Maps the columns of a file to the fields a mode shows, as `autoMap` does. */
export function autoMapMode(header: string[], fields: ImportField[], mode: ImportMode): Mapping {
  const shown = new Set(modeFields(mode));
  return autoMap(
    header,
    fields.filter((field) => shown.has(field.key)),
  );
}

/**
 * The mapping and the values set by hand of another mode: the fields both modes show keep theirs, the others lose
 * them, and each field of the new mode still without one takes the column its name matches, if no field has it.
 * @returns the new mapping, values set by hand, and what their controls hold.
 */
export function switchMode<T>(
  header: string[],
  fields: ImportField[],
  mode: ImportMode,
  current: { mapping: Mapping; fixed: FixedValues; held: Record<string, T> },
): { mapping: Mapping; fixed: FixedValues; held: Record<string, T> } {
  const shown = new Set(modeFields(mode));
  const keep = <V>(record: Record<string, V>) =>
    Object.fromEntries(Object.entries(record).filter(([key]) => shown.has(key)));
  const mapping: Mapping = Object.fromEntries(Object.entries(current.mapping).filter(([, key]) => shown.has(key)));
  const fixed = keep(current.fixed);
  const given = new Set([...Object.values(mapping), ...Object.keys(fixed)]);
  for (const [index, key] of Object.entries(autoMapMode(header, fields, mode)))
    if (mapping[Number(index)] === undefined && !given.has(key)) mapping[Number(index)] = key;
  return { mapping, fixed, held: keep(current.held) };
}

/**
 * Exchanges the columns and the values set by hand of each pair of fields.
 * @returns the new mapping, values set by hand, and what their controls hold.
 */
export function swapFields<T>(
  pairs: [string, string][],
  current: { mapping: Mapping; fixed: FixedValues; held: Record<string, T> },
): { mapping: Mapping; fixed: FixedValues; held: Record<string, T> } {
  const other = new Map(pairs.flatMap(([a, b]) => [[a, b] as const, [b, a] as const]));
  const swapKeys = <V>(record: Record<string, V>) =>
    Object.fromEntries(Object.entries(record).map(([key, value]) => [other.get(key) ?? key, value]));
  return {
    mapping: Object.fromEntries(Object.entries(current.mapping).map(([index, key]) => [index, other.get(key) ?? key])),
    fixed: swapKeys(current.fixed),
    held: swapKeys(current.held),
  };
}
