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

/**
 * The required fields no column is mapped to.
 * @returns them in field order; empty when every required field is mapped.
 */
export function missingRequired(mapping: Mapping, fields: ImportField[]): ImportField[] {
  const mapped = new Set(Object.values(mapping));
  return fields.filter((field) => field.required && !mapped.has(field.key));
}
