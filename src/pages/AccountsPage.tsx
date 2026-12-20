import { useMemo } from 'react';
import type { AccountGaps, AccountListResult, BatchDeleteResult, InstitutionDto, Result } from '@services';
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
import { CoverageGapMark } from './balances/CoverageGapMark';
import { shownNumber } from './shared/shown-number';
import { institutionOption } from './accounts/institutions';
import { currencyChoices } from './shared/currency-choices';

type AccountRow = AccountListResult['items'][number] & { uncovered?: AccountGaps & { allYears: boolean } };

type AccountsPeriod = { from: string; to: string };

type AccountFilter = { institution_id: string[]; status: AccountStatus[] };

type AccountQuery = { institution_id: number[]; status: AccountStatus[] };

type AccountValues = {
  institution_id: string;
  name: string;
  currency: string;
  status: AccountStatus;
  account_number: string;
  iban: string;
  start_balances: StartBalanceLine[];
};

type AccountChoices = {
  institutions: InstitutionDto[];
  currencies: Awaited<ReturnType<typeof currencyChoices>>;
};

const CASH_INSTITUTION_ID = '0';

const BULK_UPDATE_ROWS_HAVE_NO_START_BALANCES: AccountRow['start_balances'] = [];

const backendCurrency = (value: string | undefined) => (value === MULTI_CURRENCY || !value ? null : value);

function toInput(values: Partial<AccountValues>): Record<string, unknown> {
  return {
    ...values,
    ...('institution_id' in values && {
      institution_id: values.institution_id ? Number(values.institution_id) : null,
    }),
    ...('currency' in values && { currency: backendCurrency(values.currency) }),
    ...(values.start_balances && {
      start_balances: startBalancesOf(values.start_balances, backendCurrency(values.currency)),
    }),
  };
}

const startBalanceText = (balance: { amount: number; currency: string }) =>
  `${formatAmount(balance.amount)} ${balance.currency}`;

const config: DataPageConfig<
  AccountRow,
  AccountFilter,
  AccountValues,
  ListPage<AccountRow>,
  AccountQuery,
  AccountChoices
> = {
  title: 'Accounts',
  list: (request) => window.api.accounts.list(request as never),
  query: ({ institution_id, status }) => ({ institution_id: institution_id.map(Number), status }),
  columns: [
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
    {
      id: 'name',
      header: 'Name',
      kind: 'text',
      sortable: true,
      render: (row) => (
        <span className="inline-flex items-center gap-1">
          <span>{row.name}</span>
          {row.uncovered && <AccountGapMark uncovered={row.uncovered} />}
        </span>
      ),
    },
    {
      id: 'number',
      header: 'Number',
      kind: 'text',
      value: (row) => shownNumber(row),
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
    relationFilters: {
      ...Object.fromEntries(
        ['expenses', 'incomes', 'taxes', 'commissions', 'dividends'].map((table) => [
          table,
          (id: number) => ({ account_id: [String(id)] }),
        ]),
      ),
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
      render: ({ value, values, setValues, error, disabled }, { choices }) => (
        <SearchSelect
          label="Currency"
          required
          value={value}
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
    {
      id: 'account_number',
      label: 'Account Number',
      defaultValue: '',
      render: ({ values, ...control }) =>
        values.institution_id !== CASH_INSTITUTION_ID && (
          <TextInput label="Account Number" placeholder="Enter account number" {...control} />
        ),
    },
    {
      id: 'iban',
      label: 'IBAN',
      defaultValue: '',
      render: ({ values, ...control }) =>
        values.institution_id !== CASH_INSTITUTION_ID && (
          <TextInput label="IBAN" placeholder="Enter IBAN" {...control} />
        ),
    },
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
          accountCurrency={backendCurrency(values.currency)}
          currencies={choices.currencies ?? []}
        />
      ),
    },
  ] as DataPageConfig<
    AccountRow,
    AccountFilter,
    AccountValues,
    ListPage<AccountRow>,
    AccountQuery,
    AccountChoices
  >['fields'],
  valuesOf: (row) => ({
    institution_id: String(row.institution_id),
    name: row.name,
    currency: row.currency ?? MULTI_CURRENCY,
    status: row.status,
    account_number: row.account_number ?? '',
    iban: row.iban ?? '',
    start_balances: linesOf(row.start_balances ?? BULK_UPDATE_ROWS_HAVE_NO_START_BALANCES),
  }),
  create: (values) => window.api.accounts.create(toInput(values)) as Promise<Result<AccountRow>>,
  update: (id, values) => window.api.accounts.update(id, toInput(values)) as Promise<Result<AccountRow>>,
  bulk: [{ field: 'institution_id' }, { field: 'name' }, { field: 'currency' }, { field: 'status' }],
  batchUpdate: (selection, patch) => window.api.accounts.batchUpdate(selection as never, toInput(patch)),
  batchValues: (selection) => window.api.accounts.batchValues(selection as never),
  batchDelete: (selection) =>
    window.api.accounts.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<AccountRow>>>,
  fileName: 'accounts',
  export: (selection, columns) => window.api.accounts.export(selection as never, columns as never),
};

function accountsConfig(period: AccountsPeriod | undefined): typeof config {
  return {
    ...config,
    list: async (request) => {
      const [accounts, gaps] = await Promise.all([config.list(request), window.api.balanceChecks.gaps(period)]);
      const uncovered = new Map(gaps.map((item) => [item.account_id, { ...item, allYears: period === undefined }]));
      return { ...accounts, items: accounts.items.map((row) => ({ ...row, uncovered: uncovered.get(row.id) })) };
    },
  };
}

function AccountGapMark({ uncovered }: { uncovered: NonNullable<AccountRow['uncovered']> }) {
  const links = usePageLinks();
  const open = () =>
    links.open({ page: 'data/balances', filters: { account_id: [String(uncovered.account_id)] }, keepYear: true });
  return (
    <CoverageGapMark
      gaps={uncovered.gaps}
      withYear={uncovered.allYears}
      onOpen={uncovered.in_balance_check ? open : undefined}
    />
  );
}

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

export type AccountsPageProps = {
  period?: AccountsPeriod;
};

export function AccountsPage({ period }: AccountsPageProps) {
  const from = period?.from;
  const to = period?.to;
  const pageConfig = useMemo(() => accountsConfig(from && to ? { from, to } : undefined), [from, to]);
  return <DataPage config={pageConfig} />;
}
