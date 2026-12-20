import { SearchMultiSelect } from '../../components/base';
import type { SearchOption } from '../../components/base';
import { FilterGroup } from '../../components/data';
import { accountOption } from './accountOption';
import { institutionsByName, kindIcons } from './institutions';
import { keptAccounts, offeredAccounts } from './offeredAccounts';
import type { AccountChoices, AccountFilter } from './offeredAccounts';

export type { AccountChoices, AccountFilter };

function uniqueInstitutionOptions(choices: Partial<AccountChoices>): SearchOption[] {
  const options = new Map<string, SearchOption>();
  for (const account of offeredAccounts(choices, { institution_id: [] }))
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
  institutions?: boolean;
  unknown?: SearchOption;
  external?: SearchOption;
};

export function AccountFilterGroups<TFilter extends AccountFilter>({
  value,
  onChange,
  choices,
  institutions = true,
  unknown,
  external,
}: AccountFilterGroupsProps<TFilter>) {
  const narrowAccountsToChosenInstitutions = (next: Pick<AccountFilter, 'institution_id'>) =>
    onChange({ ...value, ...next, account_id: keptAccounts(choices, next, value.account_id, unknown, external) });
  return (
    <>
      {institutions && (
        <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
          <SearchMultiSelect
            aria-label="Institutions"
            value={value.institution_id}
            onChange={(institution_id) => narrowAccountsToChosenInstitutions({ institution_id })}
            options={uniqueInstitutionOptions(choices)}
            placeholder="All institutions"
            allLabel="All institutions"
            searchPlaceholder="Search institution..."
          />
        </FilterGroup>
      )}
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
