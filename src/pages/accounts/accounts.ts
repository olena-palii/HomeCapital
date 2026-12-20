import { Layers } from 'lucide-react';
import type { AccountDto } from '@services';
import type { SearchOption, SelectOption } from '../../components/base';
import { shownNumber } from '../shared/shown-number';
import type { AccountNumbers } from '../shared/shown-number';

export type AccountStatus = AccountDto['status'];

export const accountStatusOptions: SelectOption<AccountStatus>[] = [
  { value: 'active', label: 'Active' },
  { value: 'closed', label: 'Closed' },
];

export const statusColors: Record<AccountStatus, string> = {
  active: 'var(--color-success-light)',
  closed: 'var(--color-text-faint)',
};

export const statusName = (status: AccountStatus) =>
  accountStatusOptions.find((option) => option.value === status)?.label;

export function cardLabel(card: { name: string; currency: string | null; last_four: string }): string {
  return [card.name, card.currency ?? '', `•• ${card.last_four}`].filter(Boolean).join(' ');
}

export const MULTI_CURRENCY = 'multi';

export const MULTI_CURRENCY_LABEL = 'Multi-currency';

export const multiCurrencyOption: SearchOption = {
  value: MULTI_CURRENCY,
  label: MULTI_CURRENCY_LABEL,
  icon: Layers,
  emphasized: true,
};

export type AccountName = AccountNumbers & {
  institution_name: string;
  name: string;
  currency?: string | null;
};

export type AccountPart = { kind: 'institution' | 'hyphen' | 'name' | 'currency' | 'number'; text: string };

export function accountText(account: AccountName): string {
  return accountParts(account)
    .map((part) => part.text)
    .join(' ');
}

export function accountParts(account: AccountName): AccountPart[] {
  const parts: AccountPart[] = [
    { kind: 'institution', text: account.institution_name },
    { kind: 'hyphen', text: '-' },
    { kind: 'name', text: account.name },
    { kind: 'currency', text: account.currency ?? '' },
    { kind: 'number', text: shownNumber(account) },
  ];
  return parts.filter((part) => part.text);
}
