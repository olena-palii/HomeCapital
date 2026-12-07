import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeftRight, BanknoteArrowDown, Link2, Repeat2, Split, Unlink2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AccountChoice, TransferListOptions } from '@services';
import { AmountInput, DateField, SearchSelect, Select, StatusBadge, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Column, FormFields, PageContext, Sort, ValueControl } from '../components/data';
import { countOf, formatDate } from '../format/formatters';
import { recordFees } from './fees/fees';
import { currencyChoices } from './shared/currency-choices';
import type { ImportMode } from '../csv';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';
import type { PageBack } from './shared/PageTitle';
import { enumOptions, labelCell, yesNoAll } from './shared/options';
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
import { accountImportControls, accountParts } from './accounts/accountImport';
import { accountOption } from './accounts/accountOption';
import { accountText } from './accounts/accounts';
import { TransferOtherSideDialog } from './transfers/TransferOtherSideDialog';
import { TransferDialog } from './transfers/TransferDialog';
import { sideAmount, transferInput } from './transfers/transfers';
import type { TransferType, TransferValues } from './transfers/transfers';

/** The two sides of a transfer, as the columns of a file and of a row name them. */
const SIDES = ['from', 'to'] as const;
type Side = (typeof SIDES)[number];
const sideLabels: Record<Side, string> = { from: 'From', to: 'To' };
/** What a side moved: its name in the labels, and the start of its fields. */
const moved = { from: { label: 'Sent', key: 'sent' }, to: { label: 'Received', key: 'received' } } as const;

/** What the Show filter keeps: every transfer, those with what was sent, or those with what was received. */
type ShowFilter = 'all' | 'sent' | 'received';
const showOptions: SelectOption<ShowFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'sent', label: 'Sent' },
  { value: 'received', label: 'Received' },
];

/** Which transfers the Link Status filter keeps: all, those with both sides, or those with one. */
type SidesFilter = 'all' | 'both' | 'one';

/** The filters of Transfers: account ids as the dropdown holds them. */
type TransferFilter = {
  month: Month;
  show: ShowFilter;
  type: TransferType[];
  sides: SidesFilter;
  /** The amounts to keep, of either side, as typed. */
  amount: AmountRangeText;
  currencies: string[];
  /** Linked to a transaction: the transfers with a side made of a transaction, or the others. */
  transaction: 'all' | 'yes' | 'no';
  /** The transfers of these transactions; set by a link of Transactions or Reconciliation, not by the panel. */
  transaction_id?: string[];
} & AccountFilter;

/** Filters and optional sort that can be pre-applied when opening Transfers (for example from a report drill-down). */
export type TransferInitialFilter = Partial<TransferFilter> & {
  sort?: Sort;
};

/** The lists of Transfers. */
type TransferChoices = {
  /** Every currency with its name, the default ones first. */
  currencies: { code: string; name: string }[];
  /** The currencies of the sides of every transfer, every year. */
  usedCurrencies: string[];
} & AccountChoices;

/** The labels of the types, in their order. */
const typeLabels: Record<TransferType, string> = { transfer: 'Transfer', atm: 'ATM', fx: 'FX' };
const typeIcons: Record<TransferType, LucideIcon> = { transfer: Repeat2, atm: BanknoteArrowDown, fx: ArrowLeftRight };
const typeOptions = enumOptions(typeLabels).map((option) => ({ ...option, icon: typeIcons[option.value] }));

const sidesOptions: SelectOption<SidesFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'both', label: 'Linked' },
  { value: 'one', label: 'Unlinked' },
];

/** A row of the table, as `transfers.list` answers it. */
type TransferRow = Awaited<ReturnType<typeof window.api.transfers.list>>['items'][number];
type TransferPage = Awaited<ReturnType<typeof window.api.transfers.list>>;
/** The filter of the backend, without the sort and the page. */
type TransferQuery = Omit<TransferListOptions, 'page' | 'size' | 'sortBy' | 'sortOrder'>;
type Config = DataPageConfig<TransferRow, TransferFilter, TransferValues, TransferPage, TransferQuery, TransferChoices>;

/** The account of a side as the table shows it; nothing for a side that does not exist. */
function accountOf(account: AccountChoice | null) {
  if (!account) return null;
  return (
    <AccountLabel
      institutionName={account.institution_name}
      institutionKind={account.institution_kind}
      name={account.name}
      type={account.type}
      currency={account.currency}
      lastFour={account.last_four}
    />
  );
}

/** The institution or the account of a side as the details panel writes it; nothing for a side that does not exist. */
function accountPart(account: AccountChoice | null, show: 'institution' | 'account') {
  if (!account) return null;
  return (
    <AccountLabel
      institutionName={account.institution_name}
      institutionKind={account.institution_kind}
      name={account.name}
      type={account.type}
      currency={account.currency}
      lastFour={account.last_four}
      inline
      show={show}
    />
  );
}

/** A number or a date of the details panel, in the font the tables write them in; nothing for no value. */
function numeric(text: string | null) {
  return text === null ? null : <span className="font-numeric">{text}</span>;
}

const importAccountFields = SIDES.flatMap((side) => Object.keys(accountParts).map((part) => `${side}_${part}`));
const importAccountLabels = Object.fromEntries(
  SIDES.flatMap((side) =>
    Object.entries(accountParts).map(([part, label]) => [`${side}_${part}`, `${sideLabels[side]} ${label}`]),
  ),
);

/**
 * The controls of the values set by hand in the import wizard for the parts that name the account of a side, or of
 * a row of a statement when no side is given, as on Balances.
 */
const importControls = (side?: Side) => accountImportControls(side && { key: side, label: sideLabels[side] });

/** The columns of one side, in table order: its date, its account, what it moved, and its description. */
function sideColumns(side: Side): Column<TransferRow>[] {
  const { label, key } = moved[side];
  // The panel lists each side as a group under its account; these columns add nothing to it.
  const inGroup = { detail: () => null };
  return [
    {
      id: `${key}_date`,
      header: `${label} Date`,
      kind: 'date',
      sortable: true,
      // Sent Date orders the transfers by their date: one that was only received stands by its received date.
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
      // Everything that names the account, so an exported file is imported back into the same accounts.
      exportColumns: Object.entries(accountParts).map(([part, name]) => ({
        id: `${side}_${part}`,
        header: `${sideLabels[side]} ${name}`,
      })),
      render: (row) => accountOf(row[side]),
      // The panel lists a side as a group: its institution and account, then what it moved. A side that does not
      // exist has no rows; a line stands between the two sides.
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
        // A side always has the row of its description, empty or not, as a record of any page does.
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
      // Named so in a file, so converted amounts are never imported as entered ones by accident.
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
      // The code of the display currency beside a converted amount; nothing beside an amount that is not there.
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

/** The ids of the columns of one side. */
const columnIds = (side: Side) => sideColumns(side).map((column) => column.id);

/**
 * The columns of the two sides, value by value: the two dates, the two accounts, the amount and the currency of
 * each side, the two descriptions, so what was sent stands next to what was received.
 */
function pairedColumns(): Column<TransferRow>[] {
  const [from, to] = [sideColumns('from'), sideColumns('to')];
  // Date, account, amount with its currency, description.
  const groups = [[0], [1], [2, 3], [4]];
  return groups.flatMap((places) => [from, to].flatMap((side) => places.map((place) => side[place])));
}

/** The columns of the table: the type, then the values of the two sides in pairs. */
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

/** A field of the form that the dialog of the page draws itself: it names a value elsewhere. */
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

/** The fields of what a side moved, as Bulk Update and the import wizard name and draw them. */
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

/** The filters of the panel. */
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
      {/* Nothing to choose before the first transfer. */}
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

/** The directions of a row of a statement, as the import wizard offers them. */
const directionOptions: SelectOption<'outgoing' | 'incoming'>[] = [
  { value: 'outgoing', label: 'Outgoing' },
  { value: 'incoming', label: 'Incoming' },
];

/** The control of the direction set by hand for every row of a file. */
const directionControl: Record<string, (page: PageContext<TransferChoices>) => ValueControl> = {
  direction: () => ({
    start: 'outgoing',
    render: ({ value, onChange }) => (
      <ToggleGroup
        type="single"
        label="Direction"
        value={value as 'outgoing' | 'incoming'}
        onChange={onChange}
        options={directionOptions}
      />
    ),
    text: (value) => labelCell(directionOptions)(value as 'outgoing' | 'incoming'),
  }),
};

/**
 * The fields of a row of a bank statement, which has one date, one amount, and one account: its direction, or the
 * sign of its amount, says which side of the transfer they are.
 */
const statementFields = ['date', 'amount', 'amount_currency', 'description', ...Object.keys(accountParts)];
const statementLabels = {
  direction: 'Direction',
  date: 'Date',
  amount: 'Amount',
  amount_currency: 'Currency',
  description: 'Description',
  ...accountParts,
};

/**
 * The controls of the values set by hand for the date, the amount, and the currency of a row of a statement, as the
 * dialog draws those of a side: a statement in one currency does not name it in a column.
 */
function statementControls(today: string): Record<string, (page: PageContext<TransferChoices>) => ValueControl> {
  return {
    date: () => ({
      start: today,
      render: ({ value, onChange }) => <DateField label="Date" value={value as string} onChange={onChange} />,
      text: String,
    }),
    amount: () => ({
      start: '',
      render: ({ value, onChange }) => (
        <AmountInput label="Amount" placeholder="0.00" value={value as string} onChange={onChange} />
      ),
      text: String,
    }),
    amount_currency: ({ choices }) => ({
      start: 'EUR',
      render: ({ value, onChange }) => (
        <SearchSelect
          label="Currency"
          value={(value as string) || undefined}
          onChange={onChange}
          options={(choices.currencies ?? []).map(({ code, name }) => ({
            value: code,
            label: code,
            description: name,
          }))}
          placeholder="Select currency..."
          searchPlaceholder="Search currency..."
        />
      ),
      text: String,
    }),
  };
}

/** The fields of a side as an exported file has them: the four parts of its account, then what it moved. */
const sideFields = (side: Side) => [
  ...importAccountFields.filter((field) => field.startsWith(`${side}_`)),
  ...(['date', 'amount', 'currency', 'description'] as const).map((part) => `${moved[side].key}_${part}`),
];

/** The fields of the wizard: the type and the direction, a row of a statement, then each side by its own fields. */
const importFields = ['type', 'direction', ...statementFields, ...SIDES.flatMap(sideFields)];

/**
 * The two ways to map a file of transfers: one side, as a row of a bank statement gives it, or both sides, as a
 * file exported from the page has them. A side needs its account, amount, and currency, and a date of either side.
 */
const importModes: ImportMode[] = [
  {
    key: 'one',
    label: 'One side',
    fields: ['type', 'direction', ...statementFields],
    needs: [
      [
        { name: 'account', fields: Object.keys(accountParts) },
        { name: 'date', fields: ['date'] },
        { name: 'amount', fields: ['amount'] },
        { name: 'currency', fields: ['amount_currency'] },
      ],
    ],
  },
  {
    key: 'both',
    label: 'Both sides',
    fields: ['type'],
    sections: SIDES.map((side) => ({ name: moved[side].label, fields: sideFields(side) })),
    needs: SIDES.map((side) => [
      { name: 'account', fields: importAccountFields.filter((field) => field.startsWith(`${side}_`)) },
      { name: 'date', fields: SIDES.map((each) => `${moved[each].key}_date`) },
      { name: 'amount', fields: [`${moved[side].key}_amount`] },
      { name: 'currency', fields: [`${moved[side].key}_currency`] },
    ]),
    swap: sideFields('from').map((field, index): [string, string] => [field, sideFields('to')[index]]),
  },
];

/**
 * The parts of the description that do not change while the page is open, so the rows do not load again when the
 * amounts toggle builds the columns anew.
 */
const stable = {
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.transfers.list(request as never),
  query: (
    {
      month,
      show,
      type,
      institution_id,
      account_type,
      account_id,
      sides,
      amount,
      currencies,
      transaction,
      transaction_id,
    },
    scope,
  ) => ({
    ...dateRange(scope?.year, month),
    ...(transaction !== 'all' && { transaction: transaction === 'yes' }),
    ...(transaction_id && transaction_id.length > 0 && { transaction_id: transaction_id.map(Number) }),
    currency: scope?.currency,
    type,
    institution_id: institution_id.map(Number),
    account_type,
    account_id: account_id.map(Number),
    currencies,
    ...amountRangeQuery(amount),
    ...(sides !== 'all' && { sides }),
    // Sent keeps the transfers that have what was sent, Received those that have what was received.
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

/** The description of the page (user-interface.md 5.16); built when the page opens, so Today is that day. */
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
    ...stable,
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
        account_type: [],
        account_id: [],
        sides: 'all',
        amount: { from: '', to: '' },
        currencies: [],
        transaction: 'all',
      },
      // A month means nothing without a year: All shows every month.
      forYear: (filters, year) => (year === 'all' ? { ...filters, month: 'all' } : filters),
      render: filtersOf,
      // The columns of the other side are empty in every transfer the filter keeps.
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
    // A write answers with the stored record, without the columns of the list; the page reads only whether it worked.
    create: (values) => api().create(transferInput(values)) as ReturnType<NonNullable<Config['create']>>,
    update: (id, values) => api().update(id, transferInput(values)) as ReturnType<NonNullable<Config['update']>>,
    // A side made of a transaction takes its account, date, and currency from it.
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
      // The type, then the group of each side under its account.
      order: ['type', 'from_account', 'to_account'],
      // A transfer with both sides is linked; one with one side still waits for its other side.
      badge: (row) =>
        row.outgoing_id !== null && row.incoming_id !== null ? (
          <StatusBadge kind="success" variant="soft" icon={Link2} label="Linked" />
        ) : (
          <StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />
        ),
      // Link finds the other side of a transfer with one side; Split makes two transfers of one with both.
      action: {
        label: (row) => (row.outgoing_id !== null && row.incoming_id !== null ? 'Split' : 'Link'),
        icon: (row) => (row.outgoing_id !== null && row.incoming_id !== null ? Split : Link2),
        dialog: (row, onClose) => <TransferOtherSideDialog transfer={row} onClose={onClose} />,
      },
      // The transaction of each side made of one, then the fees.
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
    import: {
      // A page names import fields that are not values of its form: the parts that name an account.
      required: [],
      optional: importFields as (keyof TransferValues)[],
      // A file gives one side of each transfer, or both.
      modes: importModes,
      labels: { ...statementLabels, ...importAccountLabels } as Partial<Record<keyof TransferValues, string>>,
      // A statement names its columns plainly; a file exported from the page names those of each side.
      aliases: { amount_currency: ['Currency', 'CCY'] } as Partial<Record<keyof TransferValues, string[]>>,
      // The Filter step offers what to do with the sign of the amount of a statement.
      amount: 'amount' as keyof TransferValues,
      controls: {
        ...directionControl,
        ...statementControls(today),
        ...importControls(),
        ...importControls('from'),
        ...importControls('to'),
      },
      run: (rows, mapping) => window.api.transfers.import(rows, { columns: mapping }),
    },
  };
}

export type TransfersPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: TransferInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Data → Transfers (user-interface.md 5.16). */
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
