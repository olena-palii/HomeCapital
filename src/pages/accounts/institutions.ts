// Institutions as pages show them: the icon and name of each kind, and the option of a field or a filter
// (user-interface.md 1.6, 5.11).

import { Banknote, Bitcoin, Building2, Landmark } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { InstitutionDto } from '@services';
import type { SearchOption } from '../../components/base';

/** The icon of each kind of institution. */
export const kindIcons: Record<InstitutionDto['kind'], LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  broker: Building2,
  exchange: Bitcoin,
};

/** The name of each kind of institution, as tooltips name it. */
export const kindNames: Record<InstitutionDto['kind'], string> = {
  cash: 'Cash',
  bank: 'Bank',
  broker: 'Broker',
  exchange: 'Crypto Exchange',
};

/**
 * The option of an institution in a field or a filter, with its kind icon.
 * @param institution - the institution.
 * @param label - what the option shows; the name by default.
 * @param description - shown after the label in the list.
 */
export function institutionOption(
  institution: InstitutionDto,
  label = institution.name,
  description?: string,
): SearchOption {
  return {
    value: String(institution.id),
    label,
    description,
    icon: kindIcons[institution.kind],
  };
}

/**
 * Options of institutions in the order a list shows them.
 * @param options - the options, each with its kind icon.
 * @returns the options with Cash first, then A→Z by name.
 */
export function institutionsByName(options: Iterable<SearchOption>): SearchOption[] {
  return [...options].sort(
    (a, b) => Number(b.icon === kindIcons.cash) - Number(a.icon === kindIcons.cash) || a.label.localeCompare(b.label),
  );
}
