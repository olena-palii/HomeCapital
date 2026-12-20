import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeftRight, BanknoteArrowDown, Link2, Repeat2, Split, Unlink2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AccountChoice, TransferListOptions } from '@services';
import { AmountInput, DateField, SearchSelect, Select, StatusBadge, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Column, FormFields, PageContext, Sort } from '../components/data';
import { countOf, formatDate } from '../format/formatters';
import { recordFees } from './fees/fees';
import { currencyChoices } from './shared/currency-choices';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';
import type { PageBack } from './shared/PageTitle';
import { enumOptions, yesNoAll } from './shared/options';
import { RecordTransaction } from './transactions/RecordTransaction';
import { dateRange, monthOptions, todayDate } from './data/records';
import { CurrencyFilter } from './shared/CurrencyFilter';
import { AmountRangeFilter } from './shared/AmountRangeFilter';
import { amountRangeQuery } from './shared/amount-range';
import type { AmountRangeText } from './shared/amount-range';
import type { Month } from './data/records';
import { AccountLabel } from './accounts/AccountLabel';
import { AccountFilterGroups } from './accounts/accountFilters';
import type { AccountChoices, AccountFilter } from './accounts/accountFilters';
import { accountParts } from './accounts/accountParts';
import { accountOption } from './accounts/accountOption';
import { accountText } from './accounts/accounts';
import { TransferOtherSideDialog } from './transfers/TransferOtherSideDialog';
import { TransferDialog } from './transfers/TransferDialog';
import { sideAmount, transferInput } from './transfers/transfers';
import type { TransferType, TransferValues } from './transfers/transfers';

type Side = 'from' | 'to';
const sideLabels: Record<Side, string> = { from: 'From', to: 'To' };
const moved = { from: { label: 'Sent', key: 'sent' }, to: { label: 'Received', key: 'received' } } as const;

type ShowFilter = 'all' | 'sent' | 'received';
const showOptions: SelectOption<ShowFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'sent', label: 'Sent' },
  { value: 'received', label: 'Received' },
];

type SidesFilter = 'all' | 'both' | 'one';

type TransferFilter = {
  month: Month;
  show: ShowFilter;
  type: TransferType[];
  sides: SidesFilter;
  amount: AmountRangeText;
  currencies: string[];
  transaction: 'all' | 'yes' | 'no';
  transaction_id?: string[];
} & AccountFilter;

export type TransferInitialFilter = Partial<TransferFilter> & {
  sort?: Sort;
};

type TransferChoices = {
  currencies: { code: string; name: string }[];
  usedCurrencies: string[];
} & AccountChoices;

const typeLabels: Record<TransferType, string> = { transfer: 'Transfer', atm: 'ATM', fx: 'FX' };
const typeIcons: Record<TransferType, LucideIcon> = { transfer: Repeat2, atm: BanknoteArrowDown, fx: ArrowLeftRight };
const typeOptions = enumOptions(typeLabels).map((option) => ({ ...option, icon: typeIcons[option.value] }));

const sidesOptions: SelectOption<SidesFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'both', label: 'Linked' },
  { value: 'one', label: 'Unlinked' },
];

type TransferRow = Awaited<ReturnType<typeof window.api.transfers.list>>['items'][number];
type TransferPage = Awaited<ReturnType<typeof window.api.transfers.list>>;
type TransferQuery = Omit<TransferListOptions, 'page' | 'size' | 'sortBy' | 'sortOrder'>;
type Config = DataPageConfig<TransferRow, TransferFilter, TransferValues, TransferPage, TransferQuery, TransferChoices>;

function accountOf(account: AccountChoice | null) {
  if (!account) return null;
  return (
    <AccountLabel
      institutionName={account.institution_name}
      institutionKind={account.institution_kind}
      name={account.name}
      currency={account.currency}
      accountNumber={account.account_number}
      iban={account.iban}
    />
  );
}

function accountPart(account: AccountChoice | null, show: 'institution' | 'account') {
  if (!account) return null;
  return (
    <AccountLabel
      institutionName={account.institution_name}
      institutionKind={account.institution_kind}
      name={account.name}
      currency={account.currency}
      accountNumber={account.account_number}
      iban={account.iban}
      inline
      show={show}
    />
  );
}

function numeric(text: string | null) {
  return text === null ? null : <span className="font-numeric">{text}</span>;
}

function sideColumns(side: Side): Column<TransferRow>[] {
  const { label, key } = moved[side];
  const inGroup = { detail: () => null };
  return [
    {
      id: `${key}_date`,
      header: `${label} Date`,
      kind: 'date',
      sortable: true,
      ...(side === 'from' && { sortBy: 'date' }),
      ...inGroup,
    },
    {
      id: `${side}_account`,
      header: `${sideLabels[side]} Account`,
      kind: 'text',
      sortable: false,
      value: (row) => {
        const choice = row[side];
        return choice ? accountText(choice) : null;
      },
      exportColumns: Object.entries(accountParts).map(([part, name]) => ({
        id: `${side}_${part}`,
        header: `${sideLabels[side]} ${name}`,
      })),
      render: (row) => accountOf(row[side]),
      detailRows: [
        ...(side === 'to'
          ? [{ divider: (row: TransferRow) => row.outgoing_id !== null && row.incoming_id !== null }]
          : []),
        { label: `${sideLabels[side]} Institution`, value: (row) => accountPart(row[side], 'institution') },
        { label: `${sideLabels[side]} Account`, value: (row) => accountPart(row[side], 'account') },
        {
          label: `${label} Amount`,
          value: (row) => numeric(sideAmount(row[`${key}_amount`], row[`${key}_currency`])),
        },
        {
          label: `${label} Date`,
          value: (row) => numeric(row[`${key}_date`] === null ? null : formatDate(row[`${key}_date`] as string)),
        },
        {
          label: `${label} Description`,
          value: (row) => (row[`${key}_amount`] === null ? null : (row[`${key}_description`] ?? '')),
          longText: true,
        },
      ],
    },
    {
      id: `${key}_converted`,
      header: `${label} Amount`,
      exportHeader: `${label} Converted Amount`,
      kind: 'amount',
      sortable: true,
      original: { id: `${key}_amount`, header: `${label} Amount` },
      ...inGroup,
    },
    {
      id: `${key}_ccy`,
      header: `${label} Currency`,
      shortHeader: `${label} Ccy`,
      kind: 'text',
      sortable: true,
      sortBy: `${key}_currency`,
      value: (row) => (row[`${key}_converted`] == null ? null : row.currency),
      original: { id: `${key}_currency`, header: `${label} Currency` },
      exportColumns: [{ id: 'currency', header: 'Converted Currency' }],
      ...inGroup,
    },
    {
      id: `${key}_description`,
      header: `${label} Description`,
      kind: 'longText',
      sortable: true,
      ...inGroup,
    },
  ];
}

const columnIds = (side: Side) => sideColumns(side).map((column) => column.id);

function pairedColumns(): Column<TransferRow>[] {
  const [from, to] = [sideColumns('from'), sideColumns('to')];
  const [date, account, amountWithCurrency, description] = [[0], [1], [2, 3], [4]];
  const groups = [date, account, amountWithCurrency, description];
  return groups.flatMap((places) => [from, to].flatMap((side) => places.map((place) => side[place])));
}

const columns: Column<TransferRow>[] = [
  {
    id: 'type',
    header: 'Type',
    kind: 'badge',
    sortable: true,
    value: (row) => typeLabels[row.type],
    icon: (row) => typeIcons[row.type],
    minWidth: 'min-w-24',
  },
  ...pairedColumns(),
];

function accountField(side: Side): FormFields<TransferValues, TransferChoices>[number] {
  const label = `${sideLabels[side]} Account`;
  return {
    id: `${side}_account_id`,
    label,
    defaultValue: '',
    render: ({ value, onChange, error, disabled }, { choices }) => (
      <SearchSelect
        label={label}
        value={value || undefined}
        onChange={onChange}
        error={error}
        disabled={disabled}
        options={(choices.accounts ?? []).map((account) => accountOption(account))}
        placeholder="Select account..."
        searchPlaceholder="Search account..."
      />
    ),
  };
}

function movedFields(side: Side, today: string): FormFields<TransferValues, TransferChoices> {
  const { label, key } = moved[side];
  return [
    {
      id: `${key}_amount`,
      label: `${label} Amount`,
      defaultValue: '',
      render: (control) => <AmountInput label={`${label} Amount`} placeholder="0.00" {...control} />,
    },
    {
      id: `${key}_currency`,
      label: `${label} Currency`,
      defaultValue: 'EUR',
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label={`${label} Currency`}
          value={value || undefined}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={(choices.currencies ?? []).map(({ code, name }) => ({
            value: code,
            label: code,
            description: name,
          }))}
          placeholder="Select currency..."
          searchPlaceholder="Search currency..."
        />
      ),
    },
    {
      id: `${key}_date`,
      label: `${label} Date`,
      defaultValue: today,
      render: (control) => <DateField label={`${label} Date`} {...control} />,
    },
    {
      id: `${key}_description`,
      label: `${label} Description`,
      defaultValue: '',
      render: (control) => <TextInput label={`${label} Description`} placeholder="Enter description..." {...control} />,
    },
  ];
}

function filtersOf(
  value: TransferFilter,
  onChange: (value: TransferFilter) => void,
  { choices, scope }: PageContext<TransferChoices>,
): ReactNode {
  return (
    <>
      {scope?.year !== 'all' && (
        <FilterGroup title="Months" changed={value.month !== 'all'}>
          <Select
            aria-label="Months"
            value={value.month}
            onChange={(month) => onChange({ ...value, month })}
            options={monthOptions}
          />
        </FilterGroup>
      )}
      <FilterGroup title="Show" changed={value.show !== 'all'}>
        <ToggleGroup
          type="single"
          value={value.show}
          onChange={(show) => onChange({ ...value, show })}
          options={showOptions}
        />
      </FilterGroup>
      <FilterGroup title="Link Status" changed={value.sides !== 'all'}>
        <ToggleGroup
          type="single"
          value={value.sides}
          onChange={(sides) => onChange({ ...value, sides })}
          options={sidesOptions}
        />
      </FilterGroup>
      <FilterGroup title="Linked to a transaction" changed={value.transaction !== 'all'}>
        <ToggleGroup
          type="single"
          value={value.transaction}
          onChange={(transaction) => onChange({ ...value, transaction })}
          options={yesNoAll}
        />
      </FilterGroup>
      <FilterGroup title="Type" changed={value.type.length > 0}>
        <ToggleGroup
          type="multiple"
          value={value.type}
          onChange={(type) => onChange({ ...value, type })}
          options={typeOptions}
        />
      </FilterGroup>
      <AccountFilterGroups value={value} onChange={onChange} choices={choices} />
      <FilterGroup title="Amount" changed={value.amount.from !== '' || value.amount.to !== ''}>
        <AmountRangeFilter title="Amount" value={value.amount} onChange={(amount) => onChange({ ...value, amount })} />
      </FilterGroup>
      {choices.usedCurrencies && choices.usedCurrencies.length > 0 && (
        <FilterGroup title="Currency" changed={value.currencies.length > 0}>
          <CurrencyFilter
            value={value.currencies}
            onChange={(currencies) => onChange({ ...value, currencies })}
            currencies={choices.usedCurrencies}
          />
        </FilterGroup>
      )}
    </>
  );
}

const stableAcrossAmountsToggle = {
  list: (request) => window.api.transfers.list(request as never),
  query: (
    { month, show, type, institution_id, account_id, sides, amount, currencies, transaction, transaction_id },
    scope,
  ) => ({
    ...dateRange(scope?.year, month),
    ...(transaction !== 'all' && { transaction: transaction === 'yes' }),
    ...(transaction_id && transaction_id.length > 0 && { transaction_id: transaction_id.map(Number) }),
    currency: scope?.currency,
    type,
    institution_id: institution_id.map(Number),
    account_id: account_id.map(Number),
    currencies,
    ...amountRangeQuery(amount),
    ...(sides !== 'all' && { sides }),
    ...(show === 'sent' && { has: 'outgoing' as const }),
    ...(show === 'received' && { has: 'incoming' as const }),
  }),
  choices: {
    currencies: currencyChoices,
    usedCurrencies: () => window.api.transfers.originalCurrencies(),
    accounts: () => window.api.accounts.choices(),
    usedAccounts: () => window.api.transfers.options('account_id'),
  },
} satisfies Pick<Config, 'list' | 'query' | 'choices'>;

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export function transfersConfig(
  today: string,
  api: () => typeof window.api.transfers = () => window.api.transfers,
): Config {
  const fields: FormFields<TransferValues, TransferChoices> = [
    {
      id: 'type',
      label: 'Type',
      defaultValue: 'transfer',
      render: ({ value, onChange }) => (
        <ToggleGroup type="single" label="Type" value={value} onChange={onChange} options={typeOptions} />
      ),
    },
    accountField('from'),
    ...movedFields('from', today),
    accountField('to'),
    ...movedFields('to', today),
  ];
  const fees = recordFees('transfers', 'transfer');
  return {
    ...stableAcrossAmountsToggle,
    title: 'Transfers',
    columns,
    total: [
      { label: 'Total Sent', noun: 'outgoing transfer', part: 'sent' },
      { label: 'Total Received', noun: 'incoming transfer', part: 'received' },
    ],
    defaultSort: { column: 'sent_date', order: 'desc' },
    filters: {
      defaults: {
        month: 'all',
        show: 'all',
        type: [],
        institution_id: [],
        account_id: [],
        sides: 'all',
        amount: { from: '', to: '' },
        currencies: [],
        transaction: 'all',
      },
      forYear: (filters, year) => (year === 'all' ? { ...filters, month: 'all' } : filters),
      render: filtersOf,
      hides: ({ show }) => (show === 'sent' ? columnIds('to') : show === 'received' ? columnIds('from') : []),
    },
    recordName: 'transfer',
    rowName: (row) =>
      `${formatDate(row.date)} ${sideAmount(row.sent_amount, row.sent_currency) ?? sideAmount(row.received_amount, row.received_currency) ?? ''}`,
    valuesOf: (row) => ({
      type: row.type,
      from_account_id: row.from_account_id === null ? '' : String(row.from_account_id),
      sent_amount: row.sent_amount === null ? '' : String(row.sent_amount),
      sent_currency: row.sent_currency ?? '',
      sent_date: row.sent_date ?? '',
      sent_description: row.sent_description ?? '',
      to_account_id: row.to_account_id === null ? '' : String(row.to_account_id),
      received_amount: row.received_amount === null ? '' : String(row.received_amount),
      received_currency: row.received_currency ?? '',
      received_date: row.received_date ?? '',
      received_description: row.received_description ?? '',
    }),
    fields,
    dialog: ({ mode, initial, locked, notice, page, onSave, onClose }) => (
      <TransferDialog
        mode={mode}
        initial={initial}
        locked={locked}
        notice={notice}
        accounts={page.choices.accounts ?? []}
        currencies={page.choices.currencies ?? []}
        typeOptions={typeOptions}
        onSave={onSave}
        onClose={onClose}
      />
    ),
    create: (values) => api().create(transferInput(values)) as ReturnType<NonNullable<Config['create']>>,
    update: (id, values) => api().update(id, transferInput(values)) as ReturnType<NonNullable<Config['update']>>,
    locked: (row) => [
      ...(row.sent_transaction_id != null ? ['from_account_id', 'sent_date', 'sent_currency'] : []),
      ...(row.received_transaction_id != null ? ['to_account_id', 'received_date', 'received_currency'] : []),
    ],
    bulkLocked: (count) => `Skipped the locked fields of ${countOf(count, 'linked record')}`,
    bulk: [{ field: 'type' }, { field: 'from_account_id' }, { field: 'to_account_id' }],
    bulkRejected: 'the change breaks a rule of a transfer, or the transfer has no such side.',
    batchUpdate: (selection, patch) => window.api.transfers.batchUpdate(selection as never, transferInput(patch)),
    batchValues: (selection) => window.api.transfers.batchValues(selection as never),
    batchDelete: (selection) =>
      window.api.transfers.batchDelete(selection as never) as ReturnType<Config['batchDelete']>,
    details: {
      order: ['type', 'from_account', 'to_account'],
      badge: (row) =>
        row.outgoing_id !== null && row.incoming_id !== null ? (
          <StatusBadge kind="success" variant="soft" icon={Link2} label="Linked" />
        ) : (
          <StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />
        ),
      action: {
        label: (row) => (row.outgoing_id !== null && row.incoming_id !== null ? 'Split' : 'Link'),
        icon: (row) => (row.outgoing_id !== null && row.incoming_id !== null ? Split : Link2),
        dialog: (row, onClose) => <TransferOtherSideDialog transfer={row} onClose={onClose} />,
      },
      extra: (row, page) => (
        <>
          {row.sent_transaction_id != null && (
            <RecordTransaction table="transfers" id={row.id} direction="outgoing" version={page.answer} />
          )}
          {row.received_transaction_id != null && (
            <RecordTransaction table="transfers" id={row.id} direction="incoming" version={page.answer} />
          )}
          {fees.detailsExtra(row, page)}
        </>
      ),
    },
    deleteNote: fees.deleteNote,
    fileName: 'transfers',
    export: (selection, exported) => window.api.transfers.export(selection as never, exported as never),
  };
}

export type TransfersPageProps = {
  scope: DataScope;
  onWrite: () => void;
  initialFilters?: TransferInitialFilter;
  back?: PageBack;
};

export function TransfersPage({ scope, onWrite, initialFilters, back }: TransfersPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => transfersConfig(todayDate()), []);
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
