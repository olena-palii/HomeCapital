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

/** A way to map a file: the fields it shows, and what makes its mapping complete. */
export type ImportMode = {
  key: string;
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
};

/** The keys of every field a mode shows, its sections included. */
function modeFields(mode: ImportMode): string[] {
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

/** Maps the columns of a file to the fields a mode shows, as `autoMap` does. */
export function autoMapMode(header: string[], fields: ImportField[], mode: ImportMode): Mapping {
  const shown = new Set(modeFields(mode));
  return autoMap(
    header,
    fields.filter((field) => shown.has(field.key)),
  );
}
