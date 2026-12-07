// Accounts as pages show them: the names of statuses, the Multi-currency option, the shown number, and the option
// of a field or a filter (user-interface.md 1.6, 5.12).

import { Layers } from 'lucide-react';
import type { AccountDto } from '@services';
import type { SearchOption, SelectOption } from '../../components/base';
import { shownNumber } from '../shared/shown-number';
import type { AccountNumbers } from '../shared/shown-number';

export type AccountStatus = AccountDto['status'];

/** The choices of the Status filter and field. */
export const accountStatusOptions: SelectOption<AccountStatus>[] = [
  { value: 'active', label: 'Active' },
  { value: 'closed', label: 'Closed' },
];

/** The color of the dot of each status of an account or a card. */
export const statusColors: Record<AccountStatus, string> = {
  // The green of a switch that is on, as Default of Currencies.
  active: 'var(--color-success-light)',
  closed: 'var(--color-text-faint)',
};

/** The name of a status, as a table shows it. */
export const statusName = (status: AccountStatus) =>
  accountStatusOptions.find((option) => option.value === status)?.label;

/**
 * A card as lists name it: its name, its currency, and its last four digits.
 * @returns `Black UAH •• 0727`.
 */
export function cardLabel(card: { name: string; currency: string | null; last_four: string }): string {
  return [card.name, card.currency ?? '', `•• ${card.last_four}`].filter(Boolean).join(' ');
}

/** The value of the Currency field of an account without a currency. */
export const MULTI_CURRENCY = 'multi';

/** What an account without a currency shows as its currency. */
export const MULTI_CURRENCY_LABEL = 'Multi-currency';

/** The first option of the Currency field of an account, before the currencies. */
export const multiCurrencyOption: SearchOption = {
  value: MULTI_CURRENCY,
  label: MULTI_CURRENCY_LABEL,
  icon: Layers,
  emphasized: true,
};

/** What names an account. */
export type AccountName = AccountNumbers & {
  institution_name: string;
  name: string;
  /** None for a multi-currency account. */
  currency?: string | null;
};

/** One part of the name of an account. */
export type AccountPart = { kind: 'institution' | 'hyphen' | 'name' | 'currency' | 'number'; text: string };

/** The name of an account as one text, as the trigger of a dropdown shows it and its search reads it. */
export function accountText(account: AccountName): string {
  return accountParts(account)
    .map((part) => part.text)
    .join(' ');
}

/**
 * The name of an account, part by part, as every table and dropdown writes it: the institution, a hyphen, the name,
 * the currency of an account with one, then its shown number: `Fio - Main CZK 47••••3344`. The one place that sets the
 * parts and their order; a table adds its icons to them.
 * @param account - the account.
 * @returns the parts that have text.
 */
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
