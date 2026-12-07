import type { AccountChoice, BatchDeleteResult, CardListResult, Result } from '@services';
import { SearchMultiSelect, SearchSelect, TextButton, TextInput, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { usePageLinks } from './data/relations';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { AccountLabel, CardIcon } from './accounts/AccountLabel';
import { KindIcon } from './accounts/KindIcon';
import { accountOption } from './accounts/accountOption';
import { accountParts } from './accounts/accountImport';
import {
  accountStatusOptions,
  cardLabel,
  MULTI_CURRENCY,
  MULTI_CURRENCY_LABEL,
  multiCurrencyOption,
  statusColors,
  statusName,
} from './accounts/accounts';
import type { AccountStatus } from './accounts/accounts';
import { institutionsByName, kindIcons } from './accounts/institutions';
import { labelCell } from './shared/options';
import { currencyChoices } from './shared/currency-choices';

/** A listed card: the stored row with its account and the institution of that account. */
type CardRow = CardListResult['items'][number];

/** The filters of the page, as the panel holds them: ids as the dropdowns hold them. */
type CardFilter = { institution_id: string[]; account_id: string[]; status: AccountStatus[] };

/** The filters as the backend's `list` takes them. */
type CardQuery = { institution_id: number[]; account_id: number[]; status: AccountStatus[] };

/** The values of the Add / Edit form, as the form holds them; a file also names the account by its parts. */
type CardValues = {
  account_id: string;
  name: string;
  currency: string;
  last_four: string;
  status: AccountStatus;
} & Partial<Record<'institution' | 'account' | 'account_number', string>>;

/** The lists of the page. */
type CardChoices = {
  /** Every account: active ones first. */
  accounts: AccountChoice[];
  currencies: Awaited<ReturnType<typeof currencyChoices>>;
};

/** The id of Cash, whose accounts have no cards. */
const CASH = 0;

/** Form values as the backend takes them: the account id as a number, Multi-currency as none. */
function toInput(values: Partial<CardValues>): Record<string, unknown> {
  return {
    ...values,
    ...('account_id' in values && { account_id: values.account_id ? Number(values.account_id) : null }),
    ...('currency' in values && { currency: values.currency === MULTI_CURRENCY ? null : values.currency }),
  };
}

/** The account of a card without its institution: `Main CZK 47••••3344`. */
function CardAccount({ row }: { row: CardRow }) {
  return (
    <AccountLabel
      institutionName={row.institution_name}
      name={row.account_name ?? ''}
      currency={row.account_currency}
      accountNumber={row.account_number}
      iban={row.iban}
      show="account"
    />
  );
}

/** The account of a card in its details: a link that opens Accounts on that account. */
function CardAccountLink({ row }: { row: CardRow }) {
  const links = usePageLinks();
  return (
    <TextButton
      className="self-start text-left"
      onClick={() =>
        links.open({
          page: 'data/accounts',
          filters: { institution_id: [String(row.institution_id)] },
          details: row.account_id,
        })
      }
    >
      <CardAccount row={row} />
    </TextButton>
  );
}

const config: DataPageConfig<CardRow, CardFilter, CardValues, ListPage<CardRow>, CardQuery, CardChoices> = {
  title: 'Cards',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.cards.list(request as never) as unknown as Promise<ListPage<CardRow>>,
  query: ({ institution_id, account_id, status }) => ({
    institution_id: institution_id.map(Number),
    account_id: account_id.map(Number),
    status,
  }),
  columns: [
    {
      id: 'institution',
      header: 'Institution',
      kind: 'text',
      value: (row) => row.institution_name,
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          <KindIcon kind={row.institution_kind} />
          <span>{row.institution_name}</span>
        </span>
      ),
    },
    {
      id: 'name',
      header: 'Name',
      kind: 'text',
      sortable: true,
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          <CardIcon />
          <span>{row.name}</span>
        </span>
      ),
    },
    {
      id: 'last_four',
      header: 'Number',
      kind: 'text',
      sortable: true,
      value: (row) => `•• ${row.last_four}`,
      detailLabel: 'Last Four Digits',
      exportHeader: 'Last Four Digits',
    },
    {
      id: 'currency',
      header: 'Currency',
      kind: 'text',
      sortable: true,
      value: (row) => row.currency ?? MULTI_CURRENCY_LABEL,
    },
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
        { id: 'account', header: 'Account Name' },
        { id: 'account_number', header: 'Account Number' },
      ],
      render: (row) => <CardAccount row={row} />,
      detail: (row) => <CardAccountLink row={row} />,
    },
    {
      id: 'status',
      header: 'Status',
      kind: 'text',
      sortable: true,
      value: (row) => statusName(row.status),
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: statusColors[row.status] }}
          />
          <span>{statusName(row.status)}</span>
        </span>
      ),
    },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  choices: {
    accounts: () => window.api.accounts.choices(),
    currencies: currencyChoices,
  },
  filters: {
    defaults: { institution_id: [], account_id: [], status: [] },
    render: (value, onChange, { choices }) => {
      const accounts = (choices.accounts ?? []).filter((account) => account.institution_id !== CASH);
      const institutions = new Map(
        accounts.map((account) => [
          String(account.institution_id),
          {
            value: String(account.institution_id),
            label: account.institution_name,
            icon: kindIcons[account.institution_kind],
          },
        ]),
      );
      return (
        <>
          <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
            <SearchMultiSelect
              aria-label="Institutions"
              value={value.institution_id}
              onChange={(institution_id) => onChange({ ...value, institution_id })}
              options={institutionsByName(institutions.values())}
              placeholder="All institutions"
              allLabel="All institutions"
              searchPlaceholder="Search institution..."
            />
          </FilterGroup>
          <FilterGroup title="Accounts" changed={value.account_id.length > 0}>
            <SearchMultiSelect
              aria-label="Accounts"
              value={value.account_id}
              onChange={(account_id) => onChange({ ...value, account_id })}
              options={accounts
                .filter(
                  (account) =>
                    value.institution_id.length === 0 || value.institution_id.includes(String(account.institution_id)),
                )
                .map((account) => accountOption(account))}
              placeholder="All accounts"
              allLabel="All accounts"
              searchPlaceholder="Search account..."
            />
          </FilterGroup>
          <FilterGroup title="Status" changed={value.status.length > 0}>
            <ToggleGroup
              type="multiple"
              value={value.status}
              onChange={(status) => onChange({ ...value, status })}
              options={accountStatusOptions}
            />
          </FilterGroup>
        </>
      );
    },
  },
  recordName: 'card',
  rowName: (row) => `${row.institution_name} - ${cardLabel(row)}`,
  fields: [
    {
      id: 'account_id',
      label: 'Account',
      defaultValue: '',
      // The accounts of every institution but Cash, whose accounts have no cards.
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label="Account"
          required
          value={value || undefined}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={(choices.accounts ?? [])
            .filter((account) => account.institution_id !== CASH)
            .map((account) => accountOption(account))}
          placeholder="Select account..."
          searchPlaceholder="Search account..."
        />
      ),
    },
    {
      id: 'name',
      row: 'card',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter name" {...control} />,
    },
    {
      id: 'currency',
      row: 'card',
      label: 'Currency',
      defaultValue: MULTI_CURRENCY,
      // Multi-currency first, then every currency, searched by its code or name.
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label="Currency"
          required
          value={value}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={[
            multiCurrencyOption,
            ...(choices.currencies ?? []).map(({ code, name }) => ({ value: code, label: code, description: name })),
          ]}
          searchPlaceholder="Search currency..."
        />
      ),
    },
    {
      id: 'last_four',
      row: 'state',
      label: 'Last Four Digits',
      defaultValue: '',
      // Takes digits only, four at most: anything else typed or pasted is dropped.
      render: ({ onChange, ...control }) => (
        <TextInput
          label="Last Four Digits"
          required
          placeholder="Enter last four digits"
          {...control}
          onChange={(text) => onChange(text.replace(/\D/g, '').slice(0, 4))}
        />
      ),
    },
    {
      id: 'status',
      row: 'state',
      track: 'auto',
      label: 'Status',
      defaultValue: 'active',
      render: ({ value, onChange }) => (
        <ToggleGroup
          type="single"
          label="Status"
          required
          value={value}
          onChange={onChange}
          options={accountStatusOptions}
        />
      ),
    },
  ],
  valuesOf: (row) => ({
    account_id: String(row.account_id),
    name: row.name,
    currency: row.currency ?? MULTI_CURRENCY,
    last_four: row.last_four,
    status: row.status,
  }),
  // A write answers with the stored card, without the columns of the list; the page reads only whether it worked.
  create: (values) => window.api.cards.create(toInput(values)) as Promise<Result<CardRow>>,
  update: (id, values) => window.api.cards.update(id, toInput(values)) as Promise<Result<CardRow>>,
  bulk: [{ field: 'account_id' }, { field: 'currency' }, { field: 'status' }],
  batchUpdate: (selection, patch) => window.api.cards.batchUpdate(selection as never, toInput(patch)),
  batchValues: (selection) => window.api.cards.batchValues(selection as never),
  batchDelete: (selection) =>
    window.api.cards.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<CardRow>>>,
  fileName: 'cards',
  export: (selection, columns) => window.api.cards.export(selection as never, columns as never),
  import: {
    required: ['name', 'last_four'],
    optional: ['institution', 'account', 'account_number', 'currency', 'status'],
    labels: accountParts,
    aliases: { last_four: ['Number'] },
    // A file names no currency and a status as the table does.
    cells: {
      currency: (code: string) => (code === MULTI_CURRENCY ? MULTI_CURRENCY_LABEL : code),
      status: labelCell(accountStatusOptions),
    },
    run: (rows, columns) => window.api.cards.import(rows, { columns: columns }),
  },
};

/** Accounts → Cards (user-interface.md 5.12). */
export function CardsPage() {
  return <DataPage config={config} />;
}
