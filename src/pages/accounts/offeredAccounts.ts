import type { AccountChoice } from '@services';
import type { SearchOption } from '../../components/base';

export type AccountFilter = { institution_id: string[]; account_id: string[] };

export type AccountChoices = {
  accounts: AccountChoice[];
  usedAccounts: string[];
};

export function offeredAccounts(
  choices: Partial<AccountChoices>,
  filter: Pick<AccountFilter, 'institution_id'>,
): AccountChoice[] {
  const used = new Set(choices.usedAccounts ?? []);
  return (choices.accounts ?? [])
    .filter((account) => used.has(String(account.id)))
    .filter(
      (account) => filter.institution_id.length === 0 || filter.institution_id.includes(String(account.institution_id)),
    );
}

export function keptAccounts(
  choices: Partial<AccountChoices>,
  filter: Pick<AccountFilter, 'institution_id'>,
  chosen: string[],
  ...nonAccountOptionsKeptForEveryInstitution: (SearchOption | undefined)[]
): string[] {
  const offered = new Set(offeredAccounts(choices, filter).map((account) => String(account.id)));
  for (const option of nonAccountOptionsKeptForEveryInstitution) if (option) offered.add(option.value);
  return chosen.filter((id) => offered.has(id));
}
