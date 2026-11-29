// Accounts as pages show them: the names of types and statuses, the Multi-currency option, and the option of a field
// or a filter (user-interface.md 1.6, 5.12).

import { Bitcoin, CreditCard, Layers, WalletMinimal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AccountDto } from '@services';
import type { SearchOption, SelectOption } from '../../components/base';

export type AccountType = AccountDto['type'];
export type AccountStatus = AccountDto['status'];

/** The choices of the Account Type filter and field. */
export const accountTypeOptions: SelectOption<AccountType>[] = [
  { value: 'account', label: 'Account' },
  { value: 'card', label: 'Card' },
  { value: 'crypto', label: 'Crypto' },
];

/** The types of the accounts that hold money: every type but Crypto, which only a crypto exchange has. */
export const moneyTypeOptions = accountTypeOptions.filter((option) => option.value !== 'crypto');

/** Whether an account holds money: it is not a crypto account, which holds crypto currencies. */
export const holdsMoney = (account: { type: AccountType }) => account.type !== 'crypto';

/** The icon of each type of account, shown before its name in the table. */
export const accountTypeIcons: Record<AccountType, LucideIcon> = {
  account: WalletMinimal,
  card: CreditCard,
  crypto: Bitcoin,
};

/** The choices of the Status filter and field. */
export const accountStatusOptions: SelectOption<AccountStatus>[] = [
  { value: 'active', label: 'Active' },
  { value: 'closed', label: 'Closed' },
];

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

/**
 * The number of an account as tables and dropdowns show it.
 * @param lastFour - the last four digits; none for no number.
 * @returns `•• 1234`, or empty text.
 */
export function accountNumber(lastFour: string | null | undefined): string {
  return lastFour ? `•• ${lastFour}` : '';
}

/** What names an account. */
export type AccountName = {
  institution_name: string;
  name: string;
  /** None for a multi-currency account. */
  currency?: string | null;
  last_four?: string | null;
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
 * the currency of an account with one, then its number: `Monobank - Black UAH •• 1234`. The one place that sets the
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
    { kind: 'number', text: accountNumber(account.last_four) },
  ];
  return parts.filter((part) => part.text);
}
