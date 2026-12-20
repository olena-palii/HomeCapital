type Options = Record<string, unknown>;

const isOptions = (value: unknown): value is Options => typeof value === 'object' && value !== null;

const specColumns = (specs: unknown): string[] =>
  Array.isArray(specs) ? specs.filter(isOptions).map((spec) => String(spec.column)) : [];

const names = (list: unknown): string[] => (Array.isArray(list) ? list.map(String) : []);

export function columnsNamed(options: unknown): string[] {
  if (!isOptions(options) || Array.isArray(options)) return [];
  const search = isOptions(options.search) ? options.search : {};
  const anyOf = Array.isArray(options.anyOf) ? (options.anyOf as unknown[]).flat() : [];
  return [
    ...Object.keys(isOptions(options.filter) ? options.filter : {}),
    ...specColumns(options.ranges),
    ...specColumns(options.oneOf),
    ...specColumns(options.sort),
    ...names(options.notNull),
    ...names(options.groupBy),
    ...names(search.columns),
    ...specColumns(search.orOneOf),
    ...[options.column, options.yearOf, options.monthOf].filter((name) => name !== undefined).map(String),
    ...anyOf.flatMap(columnsNamed),
    ...columnsNamed(options.selection),
  ];
}
