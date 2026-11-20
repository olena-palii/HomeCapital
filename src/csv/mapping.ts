/** A field a file column can be imported into. */
export type ImportField = { key: string; label: string; required: boolean };

/** Column index -> field key; a column left out is not imported. */
export type Mapping = Record<number, string>;

/**
 * Maps each column whose header is the key or the label of a field, ignoring case; a field already mapped to an
 * earlier column is left to that one.
 * @param header - the file's header row.
 * @param fields - the importable fields.
 * @returns the mapping.
 */
export function autoMap(header: string[], fields: ImportField[]): Mapping {
  const mapping: Mapping = {};
  const used = new Set<string>();
  header.forEach((name, index) => {
    const lower = name.toLowerCase();
    const field = fields.find((f) => f.key.toLowerCase() === lower || f.label.toLowerCase() === lower);
    if (!field || used.has(field.key)) return;
    mapping[index] = field.key;
    used.add(field.key);
  });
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
