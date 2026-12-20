import type { SearchOption, SelectOption } from '../../components/base';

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

export function enumOptions<T extends string>(labels: Record<T, string>): SelectOption<T>[] {
  return (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));
}

export const yesNoAll: SelectOption<'all' | 'yes' | 'no'>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];
