import type { AccountChoice } from '@services';
import { SearchMultiSelect, ToggleGroup } from '../components/base';
import type { SearchOption, SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { accountOption } from './accountOption';
import { accountTypeOptions } from './accounts';
import type { AccountType } from './accounts';
import { institutionsByName, kindIcons } from './institutions';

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
function offeredAccounts(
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

/** The institutions of the accounts of the records, as options: each once. */
function institutionOptions(choices: Partial<AccountChoices>): SearchOption[] {
  const options = new Map<string, SearchOption>();
  for (const account of offeredAccounts(choices, { institution_id: [], account_type: [] }))
    options.set(String(account.institution_id), {
      value: String(account.institution_id),
      label: account.institution_name,
      icon: kindIcons[account.institution_kind],
    });
  return institutionsByName(options.values());
}

export type AccountFilterGroupsProps<TFilter extends AccountFilter> = {
  value: TFilter;
  onChange: (value: TFilter) => void;
  choices: Partial<AccountChoices>;
  /** The types Account Type offers, for a page whose records are not on accounts of every type; every type else. */
  types?: SelectOption<AccountType>[];
};

/**
 * The groups Institutions, Account Type, and Accounts of a filter panel. Accounts offers the accounts of the chosen
 * institutions and types, and a change of those keeps only the chosen accounts that are still offered.
 */
export function AccountFilterGroups<TFilter extends AccountFilter>({
  value,
  onChange,
  choices,
  types = accountTypeOptions,
}: AccountFilterGroupsProps<TFilter>) {
  const narrow = (next: Pick<AccountFilter, 'institution_id' | 'account_type'>) => {
    const offered = new Set(offeredAccounts(choices, next).map((account) => String(account.id)));
    onChange({ ...value, ...next, account_id: value.account_id.filter((id) => offered.has(id)) });
  };
  return (
    <>
      <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
        <SearchMultiSelect
          aria-label="Institutions"
          value={value.institution_id}
          onChange={(institution_id) => narrow({ institution_id, account_type: value.account_type })}
          options={institutionOptions(choices)}
          placeholder="All institutions"
          allLabel="All institutions"
          searchPlaceholder="Search institution..."
        />
      </FilterGroup>
      <FilterGroup title="Account Type" changed={value.account_type.length > 0}>
        <ToggleGroup
          type="multiple"
          value={value.account_type}
          onChange={(account_type) => narrow({ institution_id: value.institution_id, account_type })}
          options={types}
        />
      </FilterGroup>
      <FilterGroup title="Accounts" changed={value.account_id.length > 0}>
        <SearchMultiSelect
          aria-label="Accounts"
          value={value.account_id}
          onChange={(account_id) => onChange({ ...value, account_id })}
          options={offeredAccounts(choices, value).map((account) => accountOption(account))}
          placeholder="All accounts"
          allLabel="All accounts"
          searchPlaceholder="Search account..."
        />
      </FilterGroup>
    </>
  );
}
