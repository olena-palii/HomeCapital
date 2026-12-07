import { ComboInput, SearchSelect, TextInput } from '../../components/base';
import type { SearchOption } from '../../components/base';
import type { PageContext, ValueControl } from '../../components/data';
import type { AccountChoices } from './accountFilters';
import { institutionsByName, kindIcons } from './institutions';

/** The parts that name an account in a file, with their names in the import wizard. */
export const accountParts = {
  institution: 'Institution',
  account: 'Account Name',
  account_number: 'Account Number',
};
type AccountPart = keyof typeof accountParts;

/**
 * The controls of the values set by hand in the import wizard for the parts that name an account, which are not
 * fields of a dialog. Institution offers the institutions of the accounts by name, and Account Name the names of the
 * accounts, of the institution set by hand when there is one; any other name can be typed.
 * @param owner - for the parts of one of several accounts of a row: the start of their fields, and of their labels.
 * @returns the controls by the field of each part: `institution`, or `from_institution` for the owner `from`.
 */
export function accountImportControls(owner?: {
  key: string;
  label: string;
}): Record<string, (page: PageContext<Pick<AccountChoices, 'accounts'>>) => ValueControl> {
  const key = (part: AccountPart) => (owner ? `${owner.key}_${part}` : part);
  const label = (part: AccountPart) => (owner ? `${owner.label} ${accountParts[part]}` : accountParts[part]);
  return {
    [key('institution')]: ({ choices }) => ({
      start: '',
      render: ({ value, onChange }) => {
        const options = new Map<string, SearchOption>();
        for (const account of choices.accounts ?? [])
          options.set(account.institution_name, {
            value: account.institution_name,
            label: account.institution_name,
            icon: kindIcons[account.institution_kind],
          });
        return (
          <SearchSelect
            label={label('institution')}
            value={(value as string) || undefined}
            onChange={onChange}
            options={institutionsByName(options.values())}
            placeholder="Select institution..."
            searchPlaceholder="Search institution..."
          />
        );
      },
      text: String,
    }),
    [key('account')]: ({ choices }) => ({
      start: '',
      render: ({ value, onChange, values }) => {
        const institution = values[key('institution')];
        const names = (choices.accounts ?? [])
          .filter((account) => !institution || account.institution_name === institution)
          .map((account) => account.name);
        return (
          <ComboInput
            label={label('account')}
            placeholder="Enter name"
            value={value as string}
            onChange={onChange}
            suggestions={[...new Set(names)].sort((a, b) => a.localeCompare(b))}
          />
        );
      },
      text: String,
    }),
    [key('account_number')]: () => ({
      start: '',
      render: ({ value, onChange }) => (
        <TextInput
          label={label('account_number')}
          placeholder="Enter account number"
          value={value as string}
          onChange={onChange}
        />
      ),
      text: String,
    }),
  };
}
