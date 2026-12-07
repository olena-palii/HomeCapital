import type { AccountListResult, BatchDeleteResult, InstitutionDto, Result } from '@services';
import { SearchMultiSelect, SearchSelect, TextInput, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { AccountTypeIcon } from './accounts/AccountLabel';
import { KindIcon } from './accounts/KindIcon';
import {
  accountNumber,
  accountStatusOptions,
  accountTypeIcons,
  accountTypeOptions,
  MULTI_CURRENCY,
  MULTI_CURRENCY_LABEL,
  multiCurrencyOption,
} from './accounts/accounts';
import type { AccountStatus, AccountType } from './accounts/accounts';
import { labelCell } from './shared/options';
import { institutionOption } from './accounts/institutions';
import { currencyChoices } from './shared/currency-choices';

/** A listed account: the stored row with the name and kind of its institution. */
type AccountRow = AccountListResult['items'][number];

/** The filters of the page, as the panel holds them: institution ids as the dropdown holds them. */
type AccountFilter = { institution_id: string[]; type: AccountType[]; status: AccountStatus[] };

/** The filters as the backend's `list` takes them. */
type AccountQuery = { institution_id: number[]; type: AccountType[]; status: AccountStatus[] };

/** The values of the Add / Edit form, as the form holds them. */
type AccountValues = {
  institution_id: string;
  name: string;
  currency: string;
  type: AccountType;
  last_four: string;
  status: AccountStatus;
  /** The identifiers besides the last four digits, as typed: `UA21 3223; E-Money`. */
  identifiers: string;
};

/** The lists of the page. */
type AccountChoices = {
  /** Every institution: Cash first, then A→Z. */
  institutions: InstitutionDto[];
  currencies: Awaited<ReturnType<typeof currencyChoices>>;
};

/** The value of Cash, whose accounts have no type and no number. */
const CASH = '0';

/** The color of the dot of each status. */
const statusColors: Record<AccountStatus, string> = {
  // The green of a switch that is on, as Default of Currencies.
  active: 'var(--color-success-light)',
  closed: 'var(--color-text-faint)',
};

/** The name of a status, as the table shows it. */
const statusName = (status: AccountStatus) => accountStatusOptions.find((option) => option.value === status)?.label;

/** Form values as the backend takes them: the id as a number, Multi-currency and no digits as none. */
function toInput(values: Partial<AccountValues>): Record<string, unknown> {
  return {
    ...values,
    ...('institution_id' in values && {
      institution_id: values.institution_id ? Number(values.institution_id) : null,
    }),
    ...('currency' in values && { currency: values.currency === MULTI_CURRENCY ? null : values.currency }),
    ...('last_four' in values && { last_four: values.last_four || null }),
    ...('identifiers' in values && {
      identifiers: (values.identifiers ?? '')
        .split(';')
        .map((value) => value.trim())
        .filter(Boolean),
    }),
  };
}

const config: DataPageConfig<
  AccountRow,
  AccountFilter,
  AccountValues,
  ListPage<AccountRow>,
  AccountQuery,
  AccountChoices
> = {
  title: 'Accounts',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.accounts.list(request as never) as unknown as Promise<ListPage<AccountRow>>,
  query: ({ institution_id, type, status }) => ({ institution_id: institution_id.map(Number), type, status }),
  columns: [
    // The backend sorts accounts by the name of the institution.
    {
      id: 'institution',
      header: 'Institution',
      kind: 'text',
      sortable: true,
      sortBy: 'institution_id',
      value: (row) => row.institution_name,
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          <KindIcon kind={row.institution_kind} />
          <span>{row.institution_name}</span>
        </span>
      ),
    },
    // The card icon of the name tells the type, so the column is shown only when asked for.
    {
      id: 'type',
      header: 'Type',
      kind: 'badge',
      sortable: true,
      hidden: true,
      value: (row) => accountTypeOptions.find((option) => option.value === row.type)?.label,
      icon: (row) => accountTypeIcons[row.type],
      minWidth: 'min-w-24',
    },
    {
      id: 'name',
      header: 'Name',
      kind: 'text',
      sortable: true,
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          <AccountTypeIcon type={row.type} />
          <span>{row.name}</span>
        </span>
      ),
    },
    {
      id: 'last_four',
      header: 'Number',
      kind: 'text',
      value: (row) => accountNumber(row.last_four),
      detailLabel: 'Last Four Digits',
    },
    // The values the statements of the institution use for the account, as a file writes them.
    {
      id: 'identifiers',
      header: 'Identifiers',
      kind: 'text',
      hidden: true,
      value: (row) => row.identifiers.join('; '),
    },
    {
      id: 'currency',
      header: 'Currency',
      kind: 'text',
      sortable: true,
      value: (row) => row.currency ?? MULTI_CURRENCY_LABEL,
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
  defaultSort: { column: 'institution', order: 'asc' },
  choices: {
    institutions: () => window.api.institutions.choices(),
    currencies: currencyChoices,
  },
  filters: {
    defaults: { institution_id: [], type: [], status: [] },
    render: (value, onChange, { choices }) => (
      <>
        <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
          <SearchMultiSelect
            aria-label="Institutions"
            value={value.institution_id}
            onChange={(institution_id) => onChange({ ...value, institution_id })}
            options={(choices.institutions ?? []).map((institution) => institutionOption(institution))}
            placeholder="All institutions"
            allLabel="All institutions"
            searchPlaceholder="Search institution..."
          />
        </FilterGroup>
        <FilterGroup title="Account Type" changed={value.type.length > 0}>
          <ToggleGroup
            type="multiple"
            value={value.type}
            onChange={(type) => onChange({ ...value, type })}
            options={accountTypeOptions}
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
    ),
  },
  details: {
    relations: (id) => window.api.accounts.relations(id),
    // The records of an account: their pages are filtered by the account, not by a category or an institution.
    relationFilters: {
      ...Object.fromEntries(
        ['expenses', 'incomes', 'taxes', 'commissions', 'dividends'].map((table) => [
          table,
          (id: number) => ({ account_id: [String(id)] }),
        ]),
      ),
      // The page of formats is filtered by institution: the formats of the institution of the account.
      statement_formats: (_id: number, row: AccountRow) => ({ institution_id: [String(row.institution_id)] }),
    },
  },
  recordName: 'account',
  rowName: (row) => `${row.institution_name} - ${row.name}${row.last_four ? ` ${accountNumber(row.last_four)}` : ''}`,
  fields: [
    {
      id: 'institution_id',
      label: 'Institution',
      defaultValue: '',
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label="Institution"
          required
          value={value || undefined}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={(choices.institutions ?? []).map((institution) => institutionOption(institution))}
          placeholder="Select institution..."
          searchPlaceholder="Search institution..."
        />
      ),
    },
    {
      id: 'type',
      label: 'Type',
      defaultValue: 'account',
      // An account of Cash has no type and no number: Add and Edit leave the field out. Bulk Update shows it with
      // Account chosen and nothing to change, as that is the type the accounts of Cash get.
      render: ({ value, values, onChange, mode }) => {
        const cash = values.institution_id === CASH;
        if (cash && mode !== 'bulk') return null;
        return (
          <ToggleGroup
            type="single"
            label="Type"
            required
            value={cash ? 'account' : value}
            onChange={onChange}
            options={cash ? accountTypeOptions.map((option) => ({ ...option, disabled: true })) : accountTypeOptions}
          />
        );
      },
    },
    {
      id: 'name',
      row: 'account',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter name" {...control} />,
    },
    {
      id: 'currency',
      row: 'account',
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
    {
      id: 'last_four',
      row: 'state',
      label: 'Last Four Digits',
      defaultValue: '',
      // Takes digits only, four at most: anything else typed or pasted is dropped.
      render: ({ values, onChange, ...control }) =>
        values.institution_id !== CASH && (
          <TextInput
            label="Last Four Digits"
            placeholder="1234"
            {...control}
            onChange={(text) => onChange(text.replace(/\D/g, '').slice(0, 4))}
          />
        ),
    },
    {
      id: 'identifiers',
      label: 'Identifiers',
      defaultValue: '',
      // The values the statements of the institution use for the account, besides its last four digits.
      render: ({ values, ...control }) =>
        values.institution_id !== CASH && (
          <TextInput label="Identifiers" placeholder="UA21 3223 1300; E-Money" {...control} />
        ),
    },
  ],
  valuesOf: (row) => ({
    institution_id: String(row.institution_id),
    name: row.name,
    currency: row.currency ?? MULTI_CURRENCY,
    type: row.type,
    last_four: row.last_four ?? '',
    status: row.status,
    // Bulk Update reads the values the rows share, which hold no identifiers.
    identifiers: ((row.identifiers as string[] | undefined) ?? [])
      .filter((value) => value !== row.last_four)
      .join('; '),
  }),
  // A write answers with the stored account, without the columns of the list; the page reads only whether it worked.
  create: (values) => window.api.accounts.create(toInput(values)) as Promise<Result<AccountRow>>,
  update: (id, values) => window.api.accounts.update(id, toInput(values)) as Promise<Result<AccountRow>>,
  bulk: [{ field: 'institution_id' }, { field: 'name' }, { field: 'type' }, { field: 'currency' }, { field: 'status' }],
  batchUpdate: (selection, patch) => window.api.accounts.batchUpdate(selection as never, toInput(patch)),
  batchValues: (selection) => window.api.accounts.batchValues(selection as never),
  // A kept account comes with its institution, which names it in Cannot Delete.
  batchDelete: (selection) =>
    window.api.accounts.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<AccountRow>>>,
  fileName: 'accounts',
  export: (selection, columns) => window.api.accounts.export(selection as never, columns as never),
  import: {
    required: ['institution_id', 'name'],
    optional: ['currency', 'type', 'last_four', 'status', 'identifiers'],
    // The table calls the last four digits Number, and so does a file exported from it.
    aliases: { last_four: ['Number'], currency: ['CCY'] },
    // A file names an institution by its name, and no currency, a type, and a status as the table does.
    cells: {
      institution_id: (id: string, choices) =>
        choices.institutions?.find((institution) => String(institution.id) === id)?.name ?? '',
      currency: (code: string) => (code === MULTI_CURRENCY ? MULTI_CURRENCY_LABEL : code),
      type: labelCell(accountTypeOptions),
      status: labelCell(accountStatusOptions),
    },
    run: (rows, columns) => window.api.accounts.import(rows, { columns: columns }),
  },
};

/** Accounts → Accounts (user-interface.md 5.12). */
export function AccountsPage() {
  return <DataPage config={config} />;
}
