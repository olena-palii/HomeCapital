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
