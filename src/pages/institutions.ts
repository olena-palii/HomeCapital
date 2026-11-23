// Institutions as pages show them: the icon and name of each kind, and the option of a field or a filter
// (user-interface.md 1.6, 5.11).

import { Banknote, Building2, Landmark } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { InstitutionDto } from '@services';
import type { SearchOption } from '../components/base';

/** The icon of each kind of institution. */
export const kindIcons: Record<InstitutionDto['kind'], LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  broker: Building2,
};

/** The name of each kind of institution, as tooltips name it. */
export const kindNames: Record<InstitutionDto['kind'], string> = { cash: 'Cash', bank: 'Bank', broker: 'Broker' };

/**
 * The option of an institution in a field or a filter: its kind icon, and Cash emphasized.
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
    emphasized: institution.kind === 'cash',
  };
}
