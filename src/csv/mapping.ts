export type ImportField = {
  key: string;
  label: string;
  required: boolean;
  aliases?: string[];
};

type ColumnIndex = number;

type FieldKey = string;

export type Mapping = Record<ColumnIndex, FieldKey>;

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

export type FixedValues = Record<FieldKey, string>;

export function fixedFields(fixed: FixedValues, fields: ImportField[]): { field: ImportField; value: string }[] {
  return fields.map((field) => ({ field, value: (fixed[field.key] ?? '').trim() })).filter(({ value }) => value !== '');
}

export function missingRequired(mapping: Mapping, fields: ImportField[], fixed: FixedValues = {}): ImportField[] {
  const mapped = new Set(Object.values(mapping));
  const setByHand = new Set(fixedFields(fixed, fields).map(({ field }) => field.key));
  return fields.filter((field) => field.required && !mapped.has(field.key) && !setByHand.has(field.key));
}

export type FieldGroup = {
  name: string;
  fields: FieldKey[];
};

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

type WayToComplete = FieldGroup[];

export type ImportMode = {
  key: string;
  fields: string[];
  sections?: { name: string; fields: string[] }[];
  needs: WayToComplete[];
  message?: string;
};

function modeFields(mode: ImportMode): string[] {
  return [...mode.fields, ...(mode.sections ?? []).flatMap((section) => section.fields)];
}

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

export function autoMapMode(header: string[], fields: ImportField[], mode: ImportMode): Mapping {
  const shown = new Set(modeFields(mode));
  return autoMap(
    header,
    fields.filter((field) => shown.has(field.key)),
  );
}
