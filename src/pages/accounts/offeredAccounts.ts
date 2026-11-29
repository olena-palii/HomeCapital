import type { AccountChoice } from '@services';
import type { SearchOption } from '../../components/base';
import type { AccountType } from './accounts';

/** The filters by account of a page of records on accounts: institution and account ids as the dropdowns hold them. */
export type AccountFilter = { institution_id: string[]; account_type: AccountType[]; account_id: string[] };

/** The lists the filters by account take. */
export type AccountChoices = {
  /** Every account: active ones first, then closed ones. */
  accounts: AccountChoice[];
  /** The ids of the accounts of the records of the page, every year. */
  usedAccounts: string[];
};

/**
 * The accounts the Accounts filter offers: the accounts of the records, of the chosen institutions and types.
 * @param choices - the loaded lists.
 * @param filter - the chosen institutions and account types; none chosen offers every one.
 */
export function offeredAccounts(
  choices: Partial<AccountChoices>,
  filter: Pick<AccountFilter, 'institution_id' | 'account_type'>,
): AccountChoice[] {
  const used = new Set(choices.usedAccounts ?? []);
  return (choices.accounts ?? [])
    .filter((account) => used.has(String(account.id)))
    .filter(
      (account) => filter.institution_id.length === 0 || filter.institution_id.includes(String(account.institution_id)),
    )
    .filter((account) => filter.account_type.length === 0 || filter.account_type.includes(account.type));
}

/**
 * The chosen accounts that are still offered after a change of the institutions or the account types, for a page
 * whose institution filter is its own.
 * @param choices - the loaded lists.
 * @param filter - the institutions and account types after the change.
 * @param chosen - the chosen account ids.
 * @param apart - the options that are not accounts, Unknown and External, which every institution and type keeps.
 * @returns the account ids to keep chosen.
 */
export function keptAccounts(
  choices: Partial<AccountChoices>,
  filter: Pick<AccountFilter, 'institution_id' | 'account_type'>,
  chosen: string[],
  ...apart: (SearchOption | undefined)[]
): string[] {
  const offered = new Set(offeredAccounts(choices, filter).map((account) => String(account.id)));
  for (const option of apart) if (option) offered.add(option.value);
  return chosen.filter((id) => offered.has(id));
}
