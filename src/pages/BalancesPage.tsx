import { useMemo } from 'react';
import { SearchSelect } from '../components/base';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import { AccountLabel } from './accounts/AccountLabel';
import { AccountFilterGroups } from './accounts/accountFilters';
import type { AccountChoices, AccountFilter } from './accounts/accountFilters';
import { accountImportControls, accountParts } from './accounts/accountImport';
import { accountOption } from './accounts/accountOption';
import { holdsMoney, moneyTypeOptions } from './accounts/accounts';

/** The own filters of Balances. */
type BalanceFilter = AccountFilter;

/** Filters and optional sort that can be pre-applied when opening Balances (for example from a report drill-down). */
export type BalanceInitialFilter = Partial<CommonFilter & BalanceFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values, as the form holds them. */
type BalanceValues = { account_id: string };

/** The own lists of Balances: every account, and the ids of the accounts of the balances, every year. */
type BalanceChoices = AccountChoices;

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
      // A crypto account has no balances: it is offered nowhere on the page.
      accounts: () => window.api.accounts.choices().then((accounts) => accounts.filter(holdsMoney)),
      usedAccounts: () => window.api.balances.options('account_id'),
    },
    filters: {
      defaults: { institution_id: [], account_type: [], account_id: [] },
      query: ({ institution_id, account_type, account_id }) => ({
        institution_id: institution_id.map(Number),
        account_type,
        account_id: account_id.map(Number),
      }),
      render: (value, onChange, { choices }) => (
        <AccountFilterGroups value={value} onChange={onChange} choices={choices} types={moneyTypeOptions} />
      ),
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
      labels: accountParts,
      // A file may name the account as the table does; the Accounts page calls the last four digits Number.
      aliases: { account: ['Account'], last_four: ['Number'] },
      controls: accountImportControls(undefined, moneyTypeOptions),
    },
  });

export type BalancesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: BalanceInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Data → Balances (user-interface.md 5.7). */
export function BalancesPage({ scope, onWrite, initialFilters, back }: BalancesPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => balancesConfig(), []);
  return (
    <DataPage
      config={config}
      scope={scope}
      onWrite={onWrite}
      initialFilters={initialFilters ? filters : undefined}
      initialSort={sort}
      back={back}
    />
  );
}
