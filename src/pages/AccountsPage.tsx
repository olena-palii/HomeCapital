import type { AccountListResult, BatchDeleteResult, InstitutionDto, Result } from '@services';
import { SearchMultiSelect, SearchSelect, TextButton, TextInput, ToggleGroup } from '../components/base';
import { formatAmount, formatDate } from '../format/formatters';
import { StartBalancesField } from './accounts/StartBalancesField';
import { linesOf, startBalancesOf } from './accounts/start-balances';
import type { StartBalanceLine } from './accounts/start-balances';
import { FilterGroup, usePanelLoad } from '../components/data';
import { usePageLinks } from './data/relations';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { KindIcon } from './accounts/KindIcon';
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
import { labelCell } from './shared/options';
import { shownNumber } from './shared/shown-number';
import { institutionOption } from './accounts/institutions';
import { currencyChoices } from './shared/currency-choices';

/** A listed account: the stored row with the name and kind of its institution. */
type AccountRow = AccountListResult['items'][number];

/** The filters of the page, as the panel holds them: institution ids as the dropdown holds them. */
type AccountFilter = { institution_id: string[]; status: AccountStatus[] };

/** The filters as the backend's `list` takes them. */
type AccountQuery = { institution_id: number[]; status: AccountStatus[] };

/** The values of the Add / Edit form, as the form holds them. */
type AccountValues = {
  institution_id: string;
  name: string;
  currency: string;
  status: AccountStatus;
  account_number: string;
  iban: string;
  start_balances: StartBalanceLine[];
};

/** The fields of the import wizard: a file row may also bring a start balance of its account. */
type AccountImport = AccountValues & { start_date: string; start_amount: string; start_currency: string };

/** The lists of the page. */
type AccountChoices = {
  /** Every institution: Cash first, then A→Z. */
  institutions: InstitutionDto[];
  currencies: Awaited<ReturnType<typeof currencyChoices>>;
};

/** The value of Cash, whose accounts have no numbers. */
const CASH = '0';

/** The currency of an account as the backend has it: none for Multi-currency. */
const currencyOf = (value: string | undefined) => (value === MULTI_CURRENCY || !value ? null : value);

/**
 * Form values as the backend takes them: the id as a number, Multi-currency as none, and the filled rows of Start
 * Balances, in the currency of an account that has one.
 */
function toInput(values: Partial<AccountValues>): Record<string, unknown> {
  return {
    ...values,
    ...('institution_id' in values && {
      institution_id: values.institution_id ? Number(values.institution_id) : null,
    }),
    ...('currency' in values && { currency: currencyOf(values.currency) }),
    ...(values.start_balances && {
      start_balances: startBalancesOf(values.start_balances, currencyOf(values.currency)),
    }),
  };
}

/** A start balance as lists show it: `1,200.00 EUR`. */
const startBalanceText = (balance: { amount: number; currency: string }) =>
  `${formatAmount(balance.amount)} ${balance.currency}`;

const config: DataPageConfig<
  AccountRow,
  AccountFilter,
  AccountImport,
  ListPage<AccountRow>,
  AccountQuery,
  AccountChoices
> = {
  title: 'Accounts',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.accounts.list(request as never),
  query: ({ institution_id, status }) => ({ institution_id: institution_id.map(Number), status }),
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
    { id: 'name', header: 'Name', kind: 'text', sortable: true },
    // The account number, else the IBAN, shortened; a file has both whole.
    {
      id: 'number',
      header: 'Number',
      kind: 'text',
      value: (row) => shownNumber(row),
      // The panel shows both numbers whole.
      detailRows: [],
      exportColumns: [
        { id: 'account_number', header: 'Account Number' },
        { id: 'iban', header: 'IBAN' },
      ],
    },
    {
      id: 'account_number',
      header: 'Account Number',
      kind: 'text',
      sortable: true,
      hidden: true,
      value: (row) => row.account_number ?? '',
    },
    { id: 'iban', header: 'IBAN', kind: 'text', sortable: true, hidden: true, value: (row) => row.iban ?? '' },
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
    // Shown when ticked in Columns; a file then has a row per start balance. The panel has a section of them.
    {
      id: 'start_balances',
      header: 'Start Balances',
      kind: 'text',
      hidden: true,
      value: (row) => row.start_balances.map(startBalanceText).join(', '),
      detailRows: [],
      exportColumns: [
        { id: 'start_date', header: 'Start Date' },
        { id: 'start_amount', header: 'Start Amount' },
        { id: 'start_currency', header: 'Start Currency' },
      ],
    },
  ],
  defaultSort: { column: 'institution', order: 'asc' },
  choices: {
    institutions: () => window.api.institutions.choices(),
    currencies: currencyChoices,
  },
  filters: {
    defaults: { institution_id: [], status: [] },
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
    extra: (row, { answer }) => (
      <>
        <AccountStartBalances row={row} />
        <AccountCards id={row.id} answer={answer} />
      </>
    ),
  },
  recordName: 'account',
  rowName: (row) => [`${row.institution_name} - ${row.name}`, shownNumber(row)].filter(Boolean).join(' '),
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
      render: ({ value, values, setValues, error, disabled }, { choices }) => (
        <SearchSelect
          label="Currency"
          required
          value={value}
          // The rows of Start Balances take the currency of the account, so their errors go with the old one.
          onChange={(currency) => setValues({ currency, start_balances: values.start_balances })}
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
    // An account of Cash has no numbers: Add and Edit leave them out. Each has a row of its own: an IBAN is long.
    {
      id: 'account_number',
      label: 'Account Number',
      defaultValue: '',
      render: ({ values, ...control }) =>
        values.institution_id !== CASH && (
          <TextInput label="Account Number" placeholder="Enter account number" {...control} />
        ),
    },
    {
      id: 'iban',
      label: 'IBAN',
      defaultValue: '',
      render: ({ values, ...control }) =>
        values.institution_id !== CASH && <TextInput label="IBAN" placeholder="Enter IBAN" {...control} />,
    },
    // What the account held before its first imported transaction, per currency.
    {
      id: 'start_balances',
      label: 'Start Balances',
      defaultValue: [],
      render: ({ value, onChange, errors, disabled, values }, { choices }) => (
        <StartBalancesField
          value={value}
          onChange={onChange}
          errors={errors}
          disabled={disabled}
          accountCurrency={currencyOf(values.currency)}
          currencies={choices.currencies ?? []}
        />
      ),
    },
  ] as DataPageConfig<
    AccountRow,
    AccountFilter,
    AccountImport,
    ListPage<AccountRow>,
    AccountQuery,
    AccountChoices
  >['fields'],
  valuesOf: (row) =>
    ({
      institution_id: String(row.institution_id),
      name: row.name,
      currency: row.currency ?? MULTI_CURRENCY,
      status: row.status,
      account_number: row.account_number ?? '',
      iban: row.iban ?? '',
      // Bulk Update asks for the values of rows that are not accounts of the list: they have no start balances.
      start_balances: linesOf(row.start_balances ?? []),
    }) as AccountImport,
  // A write answers with the stored account, without the columns of the list; the page reads only whether it worked.
  create: (values) => window.api.accounts.create(toInput(values)) as Promise<Result<AccountRow>>,
  update: (id, values) => window.api.accounts.update(id, toInput(values)) as Promise<Result<AccountRow>>,
  bulk: [{ field: 'institution_id' }, { field: 'name' }, { field: 'currency' }, { field: 'status' }],
  batchUpdate: (selection, patch) => window.api.accounts.batchUpdate(selection as never, toInput(patch)),
  batchValues: (selection) => window.api.accounts.batchValues(selection as never),
  // A kept account comes with its institution, which names it in Cannot Delete.
  batchDelete: (selection) =>
    window.api.accounts.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<AccountRow>>>,
  fileName: 'accounts',
  export: (selection, columns) => window.api.accounts.export(selection as never, columns as never),
  import: {
    required: ['institution_id', 'name'],
    // A file names an account once per start balance.
    optional: ['currency', 'account_number', 'iban', 'status', 'start_date', 'start_amount', 'start_currency'],
    labels: { start_date: 'Start Date', start_amount: 'Start Amount', start_currency: 'Start Currency' },
    aliases: { currency: ['CCY'] },
    // A file names an institution by its name, and no currency and a status as the table does.
    cells: {
      institution_id: (id: string, choices) =>
        choices.institutions?.find((institution) => String(institution.id) === id)?.name ?? '',
      currency: (code: string) => (code === MULTI_CURRENCY ? MULTI_CURRENCY_LABEL : code),
      status: labelCell(accountStatusOptions),
    },
    run: (rows, columns) => window.api.accounts.import(rows, { columns: columns }),
  },
};

/**
 * The cards of an account in its details panel, active first, each with the dot of its status; a card opens Cards
 * filtered by the account. They load with the panel and after every answer of the list; no section without cards.
 */
function AccountCards({ id, answer }: { id: number; answer: unknown }) {
  const links = usePageLinks();
  const { data: cards } = usePanelLoad(id, () => window.api.cards.cardsOf(id), [answer]);
  if (!cards || cards.length === 0) return null;
  return (
    <section aria-label="Cards" className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">Cards</h3>
      {cards.map((card) => (
        <TextButton
          key={card.id}
          className="inline-flex items-center gap-2 self-start text-left"
          onClick={() => links.open({ page: 'data/cards', filters: { account_id: [String(id)] } })}
        >
          <span>{cardLabel(card)}</span>
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: statusColors[card.status] }}
          />
          <span className="text-text-muted">{statusName(card.status)}</span>
        </TextButton>
      ))}
    </section>
  );
}

/** The start balances of an account in its details panel, by currency; no section without them. */
function AccountStartBalances({ row }: { row: AccountRow }) {
  if (row.start_balances.length === 0) return null;
  return (
    <section aria-label="Start Balances" className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">Start Balances</h3>
      <ul className="flex flex-col gap-2">
        {row.start_balances.map((balance) => (
          <li key={balance.currency} className="flex items-baseline justify-between gap-4">
            <span className="font-body text-text-muted">{formatDate(balance.date)}</span>
            <span className="font-numeric text-text">{startBalanceText(balance)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Accounts → Accounts (user-interface.md 5.12). */
export function AccountsPage() {
  return <DataPage config={config} />;
}
