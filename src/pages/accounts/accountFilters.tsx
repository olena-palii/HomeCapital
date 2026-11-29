import { SearchMultiSelect, ToggleGroup } from '../../components/base';
import type { SearchOption, SelectOption } from '../../components/base';
import { FilterGroup } from '../../components/data';
import { accountOption } from './accountOption';
import { accountTypeOptions } from './accounts';
import type { AccountType } from './accounts';
import { institutionsByName, kindIcons } from './institutions';
import { keptAccounts, offeredAccounts } from './offeredAccounts';
import type { AccountChoices, AccountFilter } from './offeredAccounts';

export type { AccountChoices, AccountFilter };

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
  /** False on a page with an institution filter of its own: no Institutions group here. */
  institutions?: boolean;
  /** An option of Accounts before the accounts, for the records without one: Unknown. */
  unknown?: SearchOption;
  /** An option of Accounts after Unknown, on a page whose records may be External. */
  external?: SearchOption;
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
  institutions = true,
  unknown,
  external,
}: AccountFilterGroupsProps<TFilter>) {
  const narrow = (next: Pick<AccountFilter, 'institution_id' | 'account_type'>) =>
    onChange({ ...value, ...next, account_id: keptAccounts(choices, next, value.account_id, unknown, external) });
  return (
    <>
      {institutions && (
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
      )}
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
          options={[
            ...(unknown ? [unknown] : []),
            ...(external ? [external] : []),
            ...offeredAccounts(choices, value).map((account) => accountOption(account)),
          ]}
          placeholder="All accounts"
          allLabel="All accounts"
          searchPlaceholder="Search account..."
        />
      </FilterGroup>
    </>
  );
}
