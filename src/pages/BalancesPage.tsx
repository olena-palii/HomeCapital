import { useMemo } from 'react';
import type { AccountChoice } from '@services';
import { ComboInput, SearchMultiSelect, SearchSelect, TextInput, ToggleGroup } from '../components/base';
import type { SearchOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { PageContext, ValueControl } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import { AccountLabel } from './AccountLabel';
import { accountOption } from './accountOption';
import { accountTypeOptions } from './accounts';
import type { AccountType } from './accounts';
import { labelCell } from './data/options';
import { kindIcons } from './institutions';

/** The own filters of Balances: institution and account ids as the dropdowns hold them. */
type BalanceFilter = { institution_id: string[]; account_type: AccountType[]; account_id: string[] };

/** The own Add / Edit values, as the form holds them. */
type BalanceValues = { account_id: string };

/** The own lists of Balances. */
type BalanceChoices = {
  /** Every account: active ones first, then closed ones. */
  accounts: AccountChoice[];
  /** The ids of the accounts of the balances, every year. */
  usedAccounts: string[];
};

/**
 * The accounts the Accounts filter offers: the accounts of the balances, of the chosen institutions and types.
 * @param choices - the loaded lists.
 * @param filter - the chosen institutions and account types; none chosen offers every one.
 */
function offeredAccounts(
  choices: Partial<BalanceChoices>,
  filter: Pick<BalanceFilter, 'institution_id' | 'account_type'>,
): AccountChoice[] {
  const used = new Set(choices.usedAccounts ?? []);
  return (choices.accounts ?? [])
    .filter((account) => used.has(String(account.id)))
    .filter(
      (account) => filter.institution_id.length === 0 || filter.institution_id.includes(String(account.institution_id)),
    )
    .filter((account) => filter.account_type.length === 0 || filter.account_type.includes(account.type));
}

/** The institutions of the accounts of the balances, as options: each once, Cash first, then A→Z by name. */
function institutionOptions(choices: Partial<BalanceChoices>): SearchOption[] {
  const options = new Map<string, SearchOption>();
  for (const account of offeredAccounts(choices, { institution_id: [], account_type: [] }))
    options.set(String(account.institution_id), {
      value: String(account.institution_id),
      label: account.institution_name,
      icon: kindIcons[account.institution_kind],
    });
  return [...options.values()].sort(
    (a, b) => Number(b.icon === kindIcons.cash) - Number(a.icon === kindIcons.cash) || a.label.localeCompare(b.label),
  );
}

/**
 * The controls of the values set by hand in the import wizard: a file names an account by its parts, which are not
 * fields of the dialog. Institution offers the institutions of the accounts by name, and Account Name the names of
 * the accounts, of the institution set by hand when there is one; any other name can be typed.
 */
const importControls: Record<string, (page: PageContext<BalanceChoices>) => ValueControl> = {
  institution: ({ choices }) => ({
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
          label="Institution"
          value={(value as string) || undefined}
          onChange={onChange}
          options={[...options.values()].sort(
            (a, b) =>
              Number(b.icon === kindIcons.cash) - Number(a.icon === kindIcons.cash) || a.label.localeCompare(b.label),
          )}
          placeholder="Select institution..."
          searchPlaceholder="Search institution..."
        />
      );
    },
    text: String,
  }),
  account: ({ choices }) => ({
    start: '',
    render: ({ value, onChange, values }) => {
      const names = (choices.accounts ?? [])
        .filter((account) => !values.institution || account.institution_name === values.institution)
        .map((account) => account.name);
      return (
        <ComboInput
          label="Account Name"
          placeholder="Enter name"
          value={value as string}
          onChange={onChange}
          suggestions={[...new Set(names)].sort((a, b) => a.localeCompare(b))}
        />
      );
    },
    text: String,
  }),
  account_type: () => ({
    start: 'account',
    render: ({ value, onChange }) => (
      <ToggleGroup
        type="single"
        label="Account Type"
        value={value as AccountType}
        onChange={onChange}
        options={accountTypeOptions}
      />
    ),
    text: (value) => labelCell(accountTypeOptions)(value as AccountType),
  }),
  last_four: () => ({
    start: '',
    // Takes digits only, four at most, like the field of an account.
    render: ({ value, onChange }) => (
      <TextInput
        label="Last Four Digits"
        placeholder="1234"
        value={value as string}
        onChange={(text) => onChange(text.replace(/\D/g, '').slice(0, 4))}
      />
    ),
    text: String,
  }),
};

/** The currency of the account of this value; none for a multi-currency account or no account. */
function currencyOf(choices: Partial<BalanceChoices>, accountId: string): string | null {
  return (choices.accounts ?? []).find((account) => String(account.id) === accountId)?.currency ?? null;
}

/** A row of the table, as `balances.list` answers it. */
type BalanceRow = Awaited<ReturnType<typeof window.api.balances.list>>['items'][number];

/** The account of a balance as the table shows it; in the details panel one part of it, laid out as text. */
function accountOf(row: BalanceRow, show?: 'institution' | 'account') {
  return (
    <AccountLabel
      institutionName={row.institution_name ?? ''}
      institutionKind={row.institution_kind}
      name={row.account_name ?? ''}
      type={row.account_type}
      currency={row.account_currency}
      lastFour={row.last_four}
      inline={show !== undefined}
      show={show}
    />
  );
}

/** The description of the page (user-interface.md 5.7). */
const balancesConfig = () =>
  recordPage<typeof window.api.balances, BalanceFilter, BalanceValues, BalanceChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.balances,
    title: 'Balances',
    // The total counts accounts, not the matching records (user-interface.md 5.7).
    total: { label: 'Total Balances', noun: 'account' },
    recordName: 'balance',
    fileName: 'balances',
    columns: ({ date, amount, currency, description }) => [
      date,
      // The backend sorts balances by the institution and the name of the account.
      {
        id: 'account',
        header: 'Account',
        kind: 'text',
        sortable: true,
        sortBy: 'account_id',
        value: (row) => row.account,
        // Everything that names the account, so an exported file is imported back into the same accounts.
        exportColumns: [
          { id: 'institution', header: 'Institution' },
          { id: 'account_type', header: 'Account Type' },
          { id: 'account', header: 'Account Name' },
          { id: 'last_four', header: 'Last Four Digits' },
        ],
        render: (row) => accountOf(row),
        // The panel is narrow: the institution and the account each have a row of their own.
        detailRows: [
          { label: 'Institution', value: (row) => accountOf(row, 'institution') },
          { label: 'Account', value: (row) => accountOf(row, 'account') },
        ],
      },
      amount,
      currency,
      description,
    ],
    choices: {
      accounts: () => window.api.accounts.choices(),
      usedAccounts: () => window.api.balances.options('account_id'),
    },
    filters: {
      defaults: { institution_id: [], account_type: [], account_id: [] },
      query: ({ institution_id, account_type, account_id }) => ({
        institution_id: institution_id.map(Number),
        account_type,
        account_id: account_id.map(Number),
      }),
      render: (value, onChange, { choices }) => {
        /** Changes the institutions or the types, and keeps only the chosen accounts that are still offered. */
        const narrow = (next: Pick<BalanceFilter, 'institution_id' | 'account_type'>) => {
          const offered = new Set(offeredAccounts(choices, next).map((account) => String(account.id)));
          onChange({ ...next, account_id: value.account_id.filter((id) => offered.has(id)) });
        };
        return (
          <>
            <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
              <SearchMultiSelect
                aria-label="Institutions"
                value={value.institution_id}
                onChange={(institution_id) => narrow({ ...value, institution_id })}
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
                onChange={(account_type) => narrow({ ...value, account_type })}
                options={accountTypeOptions}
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
      },
    },
    own: {
      valuesOf: (row) => ({ account_id: String(row.account_id) }),
      // An empty account is `null`, so the backend answers that it is required.
      toInput: (values) => ({
        ...('account_id' in values && { account_id: values.account_id ? Number(values.account_id) : null }),
      }),
    },
    fields: ({ date, amount: [amount, currency], description }) => [
      date,
      {
        id: 'account_id',
        label: 'Account',
        defaultValue: '',
        // In Add an account with a currency sets the Original Currency of the balance. In Edit and Bulk Update the
        // currency stays as it is, and a change of the account clears the errors of both fields.
        render: ({ value, values, setValues, error, disabled, mode }, { choices }) => (
          <SearchSelect
            label="Account"
            required
            value={value || undefined}
            onChange={(account_id) => {
              const accountCurrency = mode === 'add' ? currencyOf(choices, account_id) : null;
              setValues({ account_id, original_currency: accountCurrency ?? values.original_currency });
            }}
            error={error}
            disabled={disabled}
            options={(choices.accounts ?? []).map((account) => accountOption(account))}
            placeholder="Select account..."
            searchPlaceholder="Search account..."
          />
        ),
      },
      amount,
      {
        ...currency,
        // In Add the currency of an account with a currency cannot be changed. A change of the currency clears the
        // errors of both fields.
        render: (control, page) =>
          currency.render(
            {
              ...control,
              onChange: (original_currency) =>
                control.setValues({ original_currency, account_id: control.values.account_id }),
              disabled:
                control.disabled ||
                (control.mode === 'add' && currencyOf(page.choices, control.values.account_id) !== null),
            },
            page,
          ),
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'account_id' },
      { field: 'original_currency', value: '' },
      { field: 'description' },
    ],
    import: {
      // Any part that names one account is enough, so none of them is required, but one has to be given.
      required: [],
      optional: ['institution', 'account_type', 'account', 'last_four', 'description'],
      oneOf: [{ name: 'account', fields: ['institution', 'account_type', 'account', 'last_four'] }],
      labels: {
        institution: 'Institution',
        account: 'Account Name',
        account_type: 'Account Type',
        last_four: 'Last Four Digits',
      },
      // A file may name the account as the table does; the Accounts page calls the last four digits Number.
      aliases: { account: ['Account'], last_four: ['Number'] },
      controls: importControls,
    },
  });

export type BalancesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Data → Balances (user-interface.md 5.7). */
export function BalancesPage({ scope, onWrite }: BalancesPageProps) {
  const config = useMemo(() => balancesConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
