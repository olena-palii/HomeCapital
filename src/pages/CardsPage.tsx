import type { AccountChoice, BatchDeleteResult, CardListResult, Result } from '@services';
import { SearchMultiSelect, SearchSelect, TextButton, TextInput, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { usePageLinks } from './data/relations';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { AccountLabel, CardIcon } from './accounts/AccountLabel';
import { KindIcon } from './accounts/KindIcon';
import { accountOption } from './accounts/accountOption';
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
import { currencyChoices } from './shared/currency-choices';

type CardRow = CardListResult['items'][number];

type CardFilter = { institution_id: string[]; account_id: string[]; status: AccountStatus[] };

type CardQuery = { institution_id: number[]; account_id: number[]; status: AccountStatus[] };

type CardValues = {
  account_id: string;
  name: string;
  currency: string;
  last_four: string;
  status: AccountStatus;
};

type CardChoices = {
  accounts: AccountChoice[];
  currencies: Awaited<ReturnType<typeof currencyChoices>>;
};

const CASH_INSTITUTION_ID = 0;

const NOT_A_DIGIT = /\D/g;
const LAST_DIGITS_SHOWN = 4;

function toInput(values: Partial<CardValues>): Record<string, unknown> {
  return {
    ...values,
    ...('account_id' in values && { account_id: values.account_id ? Number(values.account_id) : null }),
    ...('currency' in values && { currency: values.currency === MULTI_CURRENCY ? null : values.currency }),
  };
}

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
      const accounts = (choices.accounts ?? []).filter((account) => account.institution_id !== CASH_INSTITUTION_ID);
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
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label="Account"
          required
          value={value || undefined}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={(choices.accounts ?? [])
            .filter((account) => account.institution_id !== CASH_INSTITUTION_ID)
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
      render: ({ onChange, ...control }) => (
        <TextInput
          label="Last Four Digits"
          required
          placeholder="Enter last four digits"
          {...control}
          onChange={(text) => onChange(text.replace(NOT_A_DIGIT, '').slice(0, LAST_DIGITS_SHOWN))}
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
  create: (values) => window.api.cards.create(toInput(values)) as Promise<Result<CardRow>>,
  update: (id, values) => window.api.cards.update(id, toInput(values)) as Promise<Result<CardRow>>,
  bulk: [{ field: 'account_id' }, { field: 'currency' }, { field: 'status' }],
  batchUpdate: (selection, patch) => window.api.cards.batchUpdate(selection as never, toInput(patch)),
  batchValues: (selection) => window.api.cards.batchValues(selection as never),
  batchDelete: (selection) =>
    window.api.cards.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<CardRow>>>,
  fileName: 'cards',
  export: (selection, columns) => window.api.cards.export(selection as never, columns as never),
};

export function CardsPage() {
  return <DataPage config={config} />;
}
