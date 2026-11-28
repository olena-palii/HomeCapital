import type { SearchOption, SelectOption } from '../../components/base';

/**
 * Options of a catalog dropdown (country): the code, its name after it, searched by both; the chosen one shows the
 * code with the name, "CZ Czechia". The codes the page's records use come first, then every other code; each group
 * A→Z by code.
 * @param items - the whole catalog.
 * @param used - the codes the records use.
 * @returns the options.
 */
export function catalogOptions(items: { code: string; name: string }[], used: string[]): SearchOption[] {
  const inUse = new Set(used);
  const byCode = [...items].sort((a, b) => a.code.localeCompare(b.code));
  return [...byCode.filter((c) => inUse.has(c.code)), ...byCode.filter((c) => !inUse.has(c.code))].map((c) => ({
    value: c.code,
    label: c.code,
    description: c.name,
    chosenLabel: `${c.code} ${c.name}`,
  }));
}

/**
 * Options of an enum, in the order of its values: its toggle group, its Select, and the labels of its cells.
 * @param labels - the label of every value.
 * @returns the options.
 */
export function enumOptions<T extends string>(labels: Record<T, string>): SelectOption<T>[] {
  return (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));
}

/**
 * The cell of an enum value set by hand in the import wizard: its label, as the table shows it (`Broker`, not
 * `broker`). The import reads a label as its value, ignoring case.
 * @param options - the options of the enum.
 * @returns the cell of a value: its label, or the value when it has none.
 */
export function labelCell<T extends string>(options: readonly SelectOption<T>[]): (value: T) => string {
  return (value) => options.find((option) => option.value === value)?.label ?? value;
}

/** Choices of a Yes / No filter. */
export const yesNoAll: SelectOption<'all' | 'yes' | 'no'>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];
