import { Banknote, Bitcoin, Building2, Landmark } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { InstitutionDto } from '@services';
import type { SearchOption } from '../../components/base';

export const kindIcons: Record<InstitutionDto['kind'], LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  broker: Building2,
  exchange: Bitcoin,
};

export const kindNames: Record<InstitutionDto['kind'], string> = {
  cash: 'Cash',
  bank: 'Bank',
  broker: 'Broker',
  exchange: 'Crypto Exchange',
};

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

export function institutionsByName(options: Iterable<SearchOption>): SearchOption[] {
  const isCash = (option: SearchOption) => Number(option.icon === kindIcons.cash);
  return [...options].sort((a, b) => isCash(b) - isCash(a) || a.label.localeCompare(b.label));
}
