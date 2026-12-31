import { useEffect, useMemo, useState } from 'react';
import { Undo2 } from 'lucide-react';
import type {
  AccountChoice,
  CalculatedField,
  CardChoice,
  InstitutionDto,
  Result,
  StatementImportOptions,
  StatementImportResult,
  StatementOperation,
  StatementStep,
  TimeZoneChoice,
  TransactionStatus,
  UndoApprovalCounts,
} from '@services';
import { SearchMultiSelect, SearchSelect, ToggleGroup } from '../components/base';
import { FilterGroup, FormatEditor, StatementWizard, TransactionStatusBadge } from '../components/data';
import type {
  Column,
  FormatEditorProps,
  ImportCount,
  StatementOutcome,
  ValueControl,
  WizardField,
} from '../components/data';
import type { ImportMode, StatementFormat, StepRows, StoredFormat } from '../csv';
import { formatAmount, formatDate, formatDateTime, formatRate } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope, ImportDialogProps, ListPage } from './data/useDataPage';
import { dateRange } from './data/records';
import { AccountLabel } from './accounts/AccountLabel';
import { AccountFilterGroups } from './accounts/accountFilters';
import type { AccountChoices, AccountFilter } from './accounts/accountFilters';
import { accountOption } from './accounts/accountOption';
import { shownNumber } from './shared/shown-number';
import { institutionOption, institutionsByName, kindIcons } from './accounts/institutions';
import { AmountRangeFilter } from './shared/AmountRangeFilter';
import { amountRangeQuery } from './shared/amount-range';
import type { AmountRangeText } from './shared/amount-range';
import { CurrencyFilter } from './shared/CurrencyFilter';
import { currencyControl, isCurrencyKey } from './shared/currencyControl';
import { LinkedRecords } from './transactions/LinkedRecords';
import { UndoApprovalDialog } from './transactions/UndoApprovalDialog';
import { alsoDeletes } from './transactions/links';
import { historyOf, operationOptions } from './transactions/history';

type TransactionRow = Awaited<ReturnType<typeof window.api.transactions.list>>['items'][number];
type TransactionPage = Awaited<ReturnType<typeof window.api.transactions.list>>;

type Flow = 'in' | 'out';

type TransactionFilter = AccountFilter & {
  flow: Flow[];
  original_amount: AmountRangeText;
  original_currency: string[];
  bank_status: string[];
  statement_import_id: string[];
  operation: StatementOperation[];
  status: TransactionStatus[];
};

type TransactionChoices = AccountChoices & {
  institutions: InstitutionDto[];
  cards: CardChoice[];
  originalCurrencies: string[];
  statuses: string[];
  statementImports: { id: number; file_name: string; imported_at: number }[];
};

type TransactionValues = { institution_id: string; account_id: string };

const flowOptions: { value: Flow; label: string }[] = [
  { value: 'in', label: 'Money In' },
  { value: 'out', label: 'Money Out' },
];

const statusOptions: { value: TransactionStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'ignored', label: 'Ignored' },
];

const NO_ACCOUNT = '-';

const NO_CARD = '-';

function accountOf(row: TransactionRow, show?: 'institution' | 'account') {
  return (
    <AccountLabel
      institutionName={row.institution_name ?? ''}
      institutionKind={row.institution_kind}
      name={row.account_name ?? ''}
      currency={row.account_currency}
      accountNumber={row.account_number}
      iban={row.iban}
      inline={show !== undefined}
      show={show}
    />
  );
}

const valueOrNone = (value: string | null | undefined) => (value === null || value === undefined ? null : value);

const amountOrNone = (value: number | null | undefined) =>
  value === null || value === undefined ? null : formatAmount(value);

const commissionCurrency = (row: TransactionRow) =>
  row.bank_commission_amount === null ? null : (row.bank_commission_currency ?? row.original_currency);

const textColumn = (id: keyof TransactionRow, header: string): Column<TransactionRow> => ({
  id,
  header,
  kind: 'text',
  sortable: true,
  hidden: true,
  detail: (row) => valueOrNone(row[id] as string | null),
});

const amountColumn = (id: keyof TransactionRow, header: string): Column<TransactionRow> => ({
  id,
  header,
  kind: 'amount',
  sortable: true,
  hidden: true,
  detail: (row) => amountOrNone(row[id] as number | null),
});

const columns: Column<TransactionRow>[] = [
  { id: 'date', header: 'Date', kind: 'date', sortable: true },
  {
    ...textColumn('time', 'Time'),
    kind: 'text',
    detailAfter: [
      {
        label: () => 'UTC Date Time',
        value: (row) => (row.utc_datetime ? row.utc_datetime.replace('T', ' ').replace('Z', '') : null),
      },
    ],
  },
  {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    sortBy: 'account_id',
    value: (row) => row.account_name,
    exportColumns: [
      { id: 'institution', header: 'Institution' },
      { id: 'account', header: 'Account Name' },
      { id: 'account_number', header: 'Account Number' },
    ],
    render: (row) => accountOf(row),
    detailRows: [
      { label: 'Institution', value: (row) => accountOf(row, 'institution') },
      { label: 'Account', value: (row) => accountOf(row, 'account') },
    ],
  },
  textColumn('bank_transaction_type', 'Transaction Type'),
  textColumn('bank_direction', 'Direction'),
  textColumn('bank_asset', 'Asset'),
  amountColumn('bank_quantity', 'Quantity'),
  amountColumn('bank_price', 'Price'),
  {
    id: 'amount',
    header: 'Amount',
    exportHeader: 'Converted Amount',
    kind: 'amount',
    sortable: true,
    value: (row) => row.amount ?? null,
    original: { id: 'original_amount', header: 'Amount' },
    detail: (row) => formatAmount(row.original_amount),
  },
  {
    id: 'currency',
    header: 'Currency',
    exportHeader: 'Converted Currency',
    kind: 'text',
    sortable: true,
    value: (row) => (row.amount === null || row.amount === undefined ? null : row.currency),
    original: { id: 'original_currency', header: 'Currency' },
  },
  amountColumn('bank_original_amount', 'Bank Original Amount'),
  textColumn('bank_original_currency', 'Bank Original Currency'),
  {
    id: 'bank_exchange_rate',
    header: 'Exchange Rate',
    kind: 'rate',
    sortable: true,
    hidden: true,
    detail: (row) => (row.bank_exchange_rate === null ? null : formatRate(row.bank_exchange_rate)),
  },
  amountColumn('bank_balance_after', 'Balance After'),
  {
    id: 'bank_description',
    header: 'Description',
    kind: 'longText',
    sortable: true,
    detail: (row) => valueOrNone(row.bank_description),
  },
  textColumn('bank_transaction_id', 'Transaction ID'),
  textColumn('bank_variable_symbol', 'Variable Symbol'),
  textColumn('bank_constant_symbol', 'Constant Symbol'),
  textColumn('bank_specific_symbol', 'Specific Symbol'),
  textColumn('bank_reference', 'Reference'),
  textColumn('bank_status', 'Bank Status'),
  textColumn('bank_category', 'Bank Category'),
  amountColumn('bank_commission_amount', 'Commission Amount'),
  {
    ...textColumn('bank_commission_currency', 'Commission Currency'),
    value: commissionCurrency,
    detail: commissionCurrency,
  },
  textColumn('bank_commission_type', 'Commission Type'),
  textColumn('bank_commission_description', 'Commission Description'),
  amountColumn('bank_counterparty_amount', 'Counterparty Amount'),
  textColumn('bank_counterparty_currency', 'Counterparty Currency'),
  textColumn('bank_counterparty', 'Counterparty'),
  textColumn('bank_counterparty_account', 'Counterparty Account'),
  textColumn('bank_external_commission', 'External Commission'),
];

const importLabels: Record<string, string> = {
  institution_id: 'Institution',
  account_id: 'Account',
  account_number: 'Account Number',
  card_number: 'Card Number',
  date: 'Date',
  time: 'Time (if separate)',
  original_amount: 'Amount',
  original_currency: 'Currency',
  ...Object.fromEntries(
    columns.filter((column) => column.id.startsWith('bank_')).map((column) => [column.id, column.header]),
  ),
  bank_description: 'Description',
};

const importAliases: Record<string, string[]> = {
  original_amount: ['Original Amount'],
  original_currency: ['Original Currency', 'CCY'],
  bank_asset: ['Stock Ticker Symbol', 'Ticker', 'Symbol', 'Asset Type'],
  bank_category: ['MCC'],
  bank_balance_after: ['Balance'],
  bank_variable_symbol: ['Variabilní symbol', 'VS'],
  bank_constant_symbol: ['Konstantní symbol', 'KS'],
  bank_specific_symbol: ['Specifický symbol', 'SS'],
  bank_commission_type: ['Charges', 'Charge Bearer'],
};

const accountFields = ['institution_id', 'account_id', 'account_number', 'card_number'];

const bankMain = ['date', 'time', 'original_amount', 'original_currency', 'bank_description'];

const tradeMain = [
  'date',
  'time',
  'bank_direction',
  'bank_asset',
  'bank_quantity',
  'bank_price',
  'original_amount',
  'original_currency',
  'bank_description',
];

const modeKinds: Record<string, InstitutionDto['kind']> = { bank: 'bank', broker: 'broker', crypto: 'exchange' };

const otherSideKinds: AccountChoice['institution_kind'][] = ['cash', 'exchange'];

const accountMessage = 'Please map account through Account, Account Number, or Card Number';

const accountNeeds = [[{ name: 'account', fields: ['account_id', 'account_number', 'card_number'] }]];

const tableOrder = columns.map((column) => column.original?.id ?? column.id).filter((id) => id !== 'account');

const sectionsOf = (main: string[]) => [
  { name: 'Account', fields: accountFields },
  { name: 'Main', fields: main },
  { name: 'Other', fields: tableOrder.filter((id) => !main.includes(id)) },
];

const modeOf = (key: string, main: string[]): ImportMode => ({
  key,
  fields: [],
  sections: sectionsOf(main),
  needs: accountNeeds,
  message: accountMessage,
});

const importModes: ImportMode[] = [modeOf('bank', bankMain), modeOf('broker', tradeMain), modeOf('crypto', tradeMain)];

const optionalImport = [
  ...new Set(importModes.flatMap((mode) => (mode.sections ?? []).flatMap((each) => each.fields))),
].filter((key) => !['institution_id', 'date', 'original_amount'].includes(key));

type AccountAndCard = { account: string; card: string };

function AccountAndCardSelect({
  accounts,
  cards,
  value,
  onChange,
  none,
}: {
  accounts: AccountChoice[];
  cards: CardChoice[];
  value: AccountAndCard;
  onChange: (value: AccountAndCard) => void;
  none: string;
}) {
  const offered = value.account ? cards.filter((card) => String(card.account_id) === value.account) : cards;
  const cardOf = (id: string) => cards.find((card) => String(card.id) === id);
  return (
    <div className="grid grid-cols-2 items-start gap-4">
      <SearchSelect
        label="Account"
        value={value.account || NO_ACCOUNT}
        onChange={(next) => {
          const account = next === NO_ACCOUNT ? '' : next;
          const card = account && String(cardOf(value.card)?.account_id) === account ? value.card : '';
          onChange({ account, card });
        }}
        options={[{ value: NO_ACCOUNT, label: none }, ...accounts.map((account) => accountOption(account, 'account'))]}
        placeholder="Select account..."
        searchPlaceholder="Search account..."
      />
      <SearchSelect
        label="Card"
        value={value.card || undefined}
        onChange={(next) =>
          onChange(
            next === NO_CARD
              ? { account: value.account, card: '' }
              : { account: String(cardOf(next)?.account_id ?? value.account), card: next },
          )
        }
        options={[
          { value: NO_CARD, label: 'No card' },
          ...offered.map((card) => ({
            value: String(card.id),
            label: card.label,
            description: card.status === 'closed' ? 'Closed' : undefined,
          })),
        ]}
        placeholder="Select card..."
        searchPlaceholder="Search card..."
      />
    </div>
  );
}

const approvalCounts = ({ auto_approved }: StatementImportResult): ImportCount[] => [
  { count: auto_approved?.approved ?? 0, noun: 'record', verb: 'approved automatically' },
  { count: auto_approved?.ignored ?? 0, noun: 'record', verb: 'ignored automatically' },
  { count: auto_approved?.failed ?? 0, noun: 'record', verb: 'could not be approved automatically' },
];

function outcomeOf(result: StatementImportResult, approvals = approvalCounts(result)): StatementOutcome {
  return {
    ...result,
    counts: [
      { count: result.updated, noun: 'record', verb: 'updated' },
      { count: result.changed, noun: 'record', verb: 'changed' },
      ...approvals,
      { count: result.reviewed, noun: 'approved transaction', verb: 'moved to Pending: changed by the bank' },
    ],
    downloads: [{ kind: 'changed', label: 'Changed Rows', rows: result.changedRows }],
  };
}

function dataOf<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('\n'));
  return result.data;
}

const importControls = {
  institution_id: (page: { choices: Partial<TransactionChoices> }): ValueControl => {
    const ofMode = (mode: string | undefined) =>
      (page.choices.institutions ?? []).filter((institution) => !mode || institution.kind === modeKinds[mode]);
    const held = (value: unknown, mode: string | undefined) =>
      ofMode(mode).some((institution) => String(institution.id) === value) ? String(value) : '';
    return {
      start: '',
      render: ({ value, onChange, mode }) => (
        <SearchSelect
          label="Institution"
          value={held(value, mode) || undefined}
          onChange={onChange}
          options={institutionsByName(ofMode(mode).map((institution) => institutionOption(institution)))}
          placeholder="Select institution..."
          searchPlaceholder="Search institution..."
        />
      ),
      text: (value, _values, mode) => held(value, mode),
    };
  },
  account_id: (page: { choices: Partial<TransactionChoices> }): ValueControl => {
    const ofInstitution = (values: Record<string, unknown>) =>
      (page.choices.accounts ?? []).filter((account) => String(account.institution_id) === values.institution_id);
    const ofStep = (values: Record<string, unknown>) => [
      ...ofInstitution(values),
      ...(page.choices.accounts ?? []).filter(
        (account) =>
          String(account.institution_id) !== values.institution_id && otherSideKinds.includes(account.institution_kind),
      ),
    ];
    const accountOf = (value: unknown) =>
      typeof value === 'object' && value ? (value as AccountAndCard).account : value;
    const heldOf = (value: unknown, accounts: AccountChoice[]) => {
      const account = accountOf(value);
      return accounts.some((each) => String(each.id) === account) ? String(account) : '';
    };
    const cardsOfInstitution = (values: Record<string, unknown>) =>
      (page.choices.cards ?? []).filter((card) => String(card.institution_id) === values.institution_id);
    const heldCard = (value: unknown, values: Record<string, unknown>) => {
      const card = typeof value === 'object' && value ? (value as AccountAndCard).card : '';
      return cardsOfInstitution(values).some((each) => String(each.id) === card) ? card : '';
    };
    return {
      start: '',
      render: ({ value, onChange, values, none }) =>
        none === undefined ? (
          <SearchSelect
            label="Account"
            value={heldOf(value, ofStep(values)) || undefined}
            onChange={onChange}
            options={ofStep(values).map((account) => accountOption(account))}
            placeholder="Select account..."
            searchPlaceholder="Search account..."
          />
        ) : (
          <AccountAndCardSelect
            accounts={ofInstitution(values)}
            cards={cardsOfInstitution(values)}
            value={{ account: heldOf(value, ofInstitution(values)), card: heldCard(value, values) }}
            onChange={onChange}
            none={none}
          />
        ),
      text: (value, values) => heldOf(value, ofStep(values)),
      otherSide: (text, values) => {
        const account = (page.choices.accounts ?? []).find((each) => String(each.id) === text);
        return account !== undefined && String(account.institution_id) !== values.institution_id;
      },
      fileText: (value, values) => heldOf(value, ofInstitution(values)),
      card: {
        of: (value) => (typeof value === 'object' && value ? (value as AccountAndCard).card : undefined),
        value: (account, card) => ({ account, card }),
      },
      short: (text, values) => {
        const account = (page.choices.accounts ?? []).find((each) => String(each.id) === text);
        if (!account) return text;
        const name = [account.name, shownNumber(account)].filter(Boolean).join(' ');
        return String(account.institution_id) === values.institution_id
          ? name
          : `${account.institution_name} - ${name}`;
      },
    };
  },
};

type TransactionConfig = DataPageConfig<
  TransactionRow,
  TransactionFilter,
  TransactionValues,
  ListPage<TransactionRow> & TransactionPage,
  object,
  TransactionChoices
>;

export type TransactionTable = Pick<
  TransactionConfig,
  'list' | 'filledColumns' | 'query' | 'defaultSort' | 'columns' | 'choices'
> & { filters: NonNullable<TransactionConfig['filters']> };

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation shows the table of the page.
export function transactionTable(withStatus: boolean): TransactionTable {
  return {
    list: (request) => window.api.transactions.list({ ...(request as object), withProposals: false }),
    filledColumns: (query) => window.api.transactions.filledColumns(query),
    query: (
      {
        institution_id,
        account_id,
        original_amount,
        original_currency,
        flow,
        bank_status,
        statement_import_id,
        operation,
        status,
      },
      scope,
    ) => ({
      ...dateRange(scope?.year, 'all'),
      currency: scope?.currency,
      institution_id: institution_id.map(Number),
      account_id: account_id.map(Number),
      ...amountRangeQuery(original_amount),
      original_currency,
      flow,
      bank_status,
      statement_import_id: statement_import_id.map(Number),
      operation,
      ...(status.length > 0 && { status }),
    }),
    defaultSort: { column: 'date', order: 'desc' },
    columns,
    choices: {
      accounts: () => window.api.accounts.choices(),
      cards: () => window.api.cards.choices(),
      usedAccounts: () => window.api.transactions.options('account_id'),
      institutions: () => window.api.institutions.choices(),
      originalCurrencies: () => window.api.transactions.originalCurrencies(),
      statuses: () => window.api.transactions.options('bank_status'),
      statementImports: () => window.api.statementImports.choices(),
    },
    filters: {
      defaults: {
        institution_id: [],
        account_id: [],
        flow: [],
        original_amount: { from: '', to: '' },
        original_currency: [],
        bank_status: [],
        statement_import_id: [],
        operation: [],
        status: [],
      },
      render: (value, onChange, { choices }) => (
        <>
          {withStatus && (
            <FilterGroup title="Status" changed={value.status.length > 0}>
              <ToggleGroup
                type="multiple"
                value={value.status}
                onChange={(status) => onChange({ ...value, status })}
                options={statusOptions}
              />
            </FilterGroup>
          )}
          <AccountFilterGroups value={value} onChange={onChange} choices={choices} />
          <FilterGroup title="Flow" changed={value.flow.length > 0}>
            <ToggleGroup
              type="multiple"
              value={value.flow}
              onChange={(flow) => onChange({ ...value, flow })}
              options={flowOptions}
            />
          </FilterGroup>
          <FilterGroup
            title="Original Amount"
            changed={value.original_amount.from !== '' || value.original_amount.to !== ''}
          >
            <AmountRangeFilter
              title="Original Amount"
              value={value.original_amount}
              onChange={(original_amount) => onChange({ ...value, original_amount })}
            />
          </FilterGroup>
          {choices.originalCurrencies && choices.originalCurrencies.length > 0 && (
            <FilterGroup title="Original Currency" changed={value.original_currency.length > 0}>
              <CurrencyFilter
                value={value.original_currency}
                onChange={(original_currency) => onChange({ ...value, original_currency })}
                currencies={choices.originalCurrencies}
              />
            </FilterGroup>
          )}
          {choices.statuses && choices.statuses.length > 0 && (
            <FilterGroup title="Bank Status" changed={value.bank_status.length > 0}>
              <SearchMultiSelect
                aria-label="Bank Status"
                value={value.bank_status}
                onChange={(bank_status) => onChange({ ...value, bank_status })}
                options={choices.statuses.map((status) => ({ value: status, label: status }))}
                placeholder="All statuses"
                allLabel="All statuses"
                searchPlaceholder="Search status..."
              />
            </FilterGroup>
          )}
          {choices.statementImports && choices.statementImports.length > 0 && (
            <FilterGroup title="Statement" changed={value.statement_import_id.length > 0}>
              <SearchMultiSelect
                aria-label="Statement"
                value={value.statement_import_id}
                onChange={(statement_import_id) =>
                  onChange({
                    ...value,
                    statement_import_id,
                    operation: statement_import_id.length > 0 ? value.operation : [],
                  })
                }
                options={choices.statementImports.map((statement) => ({
                  value: String(statement.id),
                  label: statement.file_name,
                  aside: formatDateTime(statement.imported_at).split(' '),
                }))}
                placeholder="All statements"
                allLabel="All statements"
                searchPlaceholder="Search statement..."
              />
            </FilterGroup>
          )}
          {value.statement_import_id.length > 0 && (
            <FilterGroup title="Operation" changed={value.operation.length > 0}>
              <ToggleGroup
                type="multiple"
                value={value.operation}
                onChange={(operation) => onChange({ ...value, operation })}
                options={operationOptions}
              />
            </FilterGroup>
          )}
        </>
      ),
    },
  };
}

const transactionsConfig = (): TransactionConfig => ({
  ...transactionTable(true),
  title: 'Transactions',
  recordName: 'transaction',
  fileName: 'transactions',
  total: [
    { label: 'Money In', part: 'in' },
    { label: 'Money Out', part: 'out' },
  ],
  details: {
    badge: (row) => <TransactionStatusBadge status={row.status} />,
    relations: async (id) =>
      (await window.api.transactions.relations(id)).filter((relation) => relation.table === 'statement_imports'),
    relationFilters: { statement_imports: (id) => ({ transaction_id: [String(id)] }) },
    history: async (id) => historyOf(await window.api.transactionHistory.of(id), columns),
    extra: (row, page) => <LinkedRecords id={row.id} version={page.answer} />,
  },
  deleteNote: async (selection) => alsoDeletes(await window.api.transactions.relations(selection as never)),
  rowName: (row) => `${formatDate(row.date)} ${formatAmount(row.original_amount)} ${row.original_currency}`,
  fields: [],
  batchDelete: (selection) => window.api.transactions.batchDelete(selection as never) as never,
  export: (selection, exported) => window.api.transactions.export(selection as never, exported as never),
  import: {
    required: ['institution_id', 'date', 'original_amount'] as never[],
    optional: optionalImport as never[],
    handOnly: ['institution_id', 'account_id'],
    labels: importLabels,
    aliases: importAliases,
    controls: importControls,
    dialog: (props) => <StatementImport {...props} />,
  },
});

const modeOfKind = Object.fromEntries(Object.entries(modeKinds).map(([mode, kind]) => [kind, mode]));

const accountGroups = [{ name: 'account', fields: ['account_id', 'account_number', 'card_number'] }];

const calculatedFields: Record<CalculatedField, true> = {
  original_amount: true,
  bank_commission_amount: true,
  bank_quantity: true,
  bank_price: true,
  bank_original_amount: true,
  bank_exchange_rate: true,
  bank_balance_after: true,
  bank_counterparty_amount: true,
};

const flagged = (fields: WizardField[]): WizardField[] =>
  fields.map((field) => ({
    ...field,
    institution: field.key === 'institution_id' || undefined,
    account: field.key === 'account_id' || undefined,
    currency: field.key === 'original_currency' || undefined,
    commission: field.key === 'bank_commission_amount' || undefined,
    number: field.key in calculatedFields || undefined,
  }));

function statementFields(
  choices: Partial<Pick<TransactionChoices, 'institutions' | 'accounts' | 'cards'>>,
): WizardField[] {
  const required = ['institution_id', 'date', 'original_amount'];
  const controls: Record<string, (page: { choices: Partial<TransactionChoices> }) => ValueControl> = importControls;
  return flagged(
    [...required, ...optionalImport].map((key) => ({
      key,
      label: importLabels[key] ?? key,
      aliases: importAliases[key],
      required: required.includes(key),
      control:
        controls[key]?.({ choices }) ?? (isCurrencyKey(key) ? currencyControl(importLabels[key] ?? key) : undefined),
      amount: key === 'original_amount' || undefined,
      handOnly: key === 'institution_id' || key === 'account_id' || undefined,
    })),
  );
}

function statementInstitutions(choices: Partial<Pick<TransactionChoices, 'institutions'>>) {
  return (choices.institutions ?? []).map((institution) => ({
    id: institution.id,
    name: institution.name,
    icon: kindIcons[institution.kind],
    mode: modeOfKind[institution.kind],
  }));
}

const previewAmounts = (step: StepRows, field: string) =>
  window.api.transactions.statementAmounts(withoutInstitution(step), { field: field as CalculatedField });

function withoutInstitution(step: StepRows): StatementStep {
  const [header = []] = step.rows;
  const keep = header.map((name) => step.columns[name] !== 'institution_id');
  return {
    name: step.name,
    rows: step.rows.map((row) => row.filter((_, index) => keep[index])),
    columns: Object.fromEntries(Object.entries(step.columns).filter(([, key]) => key !== 'institution_id')),
    ...(step.calculated ? { calculated: step.calculated } : {}),
    ...(step.amount_includes_commission ? { amount_includes_commission: true } : {}),
    ...(step.commission_paid_by ? { commission_paid_by: step.commission_paid_by } : {}),
    positions: step.positions,
  };
}

function institutionOf(steps: StepRows[]): number {
  for (const step of steps) {
    const at = (step.rows[0] ?? []).findIndex((name) => step.columns[name] === 'institution_id');
    if (at >= 0 && step.rows[1]) return Number(step.rows[1][at]);
  }
  return Number.NaN;
}

function StatementImport({ fields, choices, onImported, onDownload, onClose }: ImportDialogProps<TransactionChoices>) {
  const [formats, setFormats] = useState<StoredFormat[] | null>(null);
  const [zones, setZones] = useState<{ choices: TimeZoneChoice[]; local: string } | null>(null);
  const [undoing, setUndoing] = useState<Undoing | null>(null);
  const [demo, setDemo] = useState(false);
  const load = () => window.api.statementFormats.all().then(setFormats);
  useEffect(() => {
    void window.api.statementFormats.all().then(setFormats);
    void window.api.demo.state().then(({ open }) => setDemo(open));
    void Promise.all([window.api.timeZones.choices(), window.api.timeZones.local()]).then(([choices, local]) =>
      setZones({ choices, local }),
    );
  }, []);
  if (!formats || !zones) return null;

  const undoable = (result: StatementImportResult): StatementOutcome => {
    const id = result.auto_approved?.approval_id ?? null;
    if (id === null) return outcomeOf(result);
    return {
      ...outcomeOf(result),
      action: {
        label: 'Undo Approvals',
        icon: Undo2,
        onClick: (done) =>
          void window.api.approvals.undoCounts({ approval_id: [id] }).then((counts) =>
            setUndoing({
              id,
              counts,
              done: ({ undone }) => done(outcomeOf(result, [{ count: undone, noun: 'approval', verb: 'undone' }])),
            }),
          ),
      },
    };
  };

  const undo = async ({ id, done }: Undoing) => {
    const result = await window.api.approvals.undo({ approval_id: [id] });
    if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
    setUndoing(null);
    done(result.data);
    onImported();
    return null;
  };

  return (
    <>
      <StatementWizard
        fields={flagged(fields)}
        formats={formats.map((format) => withKnownAccounts(format, choices.accounts ?? []))}
        institutions={statementInstitutions(choices)}
        timeZones={zones.choices}
        localTimeZone={zones.local}
        modes={importModes}
        oneOf={accountGroups}
        confirmFields={[
          { key: 'period_from', label: 'Statement From' },
          { key: 'period_to', label: 'Statement To' },
        ]}
        previewAmounts={previewAmounts}
        {...(demo && { notice: 'This goes into the demo data, which Remove Demo deletes.' })}
        confirmValues={async (steps): Promise<Record<string, string>> => {
          const dates = await window.api.transactions.statementDates(steps.map(withoutInstitution));
          return dates ? { period_from: dates.from, period_to: dates.to } : {};
        }}
        onImport={async (steps, more) => {
          const options: StatementImportOptions = {
            institution_id: institutionOf(steps),
            ...(more.account === undefined ? {} : { account_id: Number(more.account) }),
            ...(more.card === undefined ? {} : { card_id: Number(more.card) }),
            file_name: more.fileName,
            period: { from: more.values.period_from || undefined, to: more.values.period_to || undefined },
            ...(more.formatId === undefined ? {} : { format_id: more.formatId }),
            time_zone: more.timeZone,
            row_order: more.rowOrder,
            file_rows: more.rows,
          };
          try {
            return undoable(
              dataOf(await window.api.transactions.importStatement(steps.map(withoutInstitution), options)),
            );
          } finally {
            onImported();
          }
        }}
        onSaveFormat={async (format, id) => {
          const saved = await (id === undefined
            ? window.api.statementFormats.create(format)
            : window.api.statementFormats.update(id, format));
          if (!saved.ok) return { ok: false, message: saved.issues.map((issue) => issue.message).join('\n') };
          await load();
          return { ok: true };
        }}
        onDownload={onDownload}
        onClose={onClose}
      />
      {undoing && (
        <UndoApprovalDialog
          counts={undoing.counts}
          one={false}
          onUndo={() => undo(undoing)}
          onClose={() => setUndoing(null)}
        />
      )}
    </>
  );
}

type Undoing = { id: number; counts: UndoApprovalCounts; done: (counts: UndoApprovalCounts) => void };

function withKnownAccounts<F extends StatementFormat>(format: F, accounts: { id: number }[]): F {
  const known = new Set(accounts.map((account) => String(account.id)));
  return {
    ...format,
    steps: format.steps.map((step) => {
      const { account_id: set, ...others } = step.fixed;
      return set && !known.has(set) ? { ...step, fixed: others } : step;
    }),
  };
}

export function StatementFormatEditor({
  choices,
  format,
  ...props
}: Omit<FormatEditorProps, 'fields' | 'institutions' | 'modes' | 'oneOf'> & {
  choices: Partial<Pick<TransactionChoices, 'institutions' | 'accounts' | 'cards'>>;
}) {
  return (
    <FormatEditor
      {...(format ? { format: withKnownAccounts(format, choices.accounts ?? []) } : {})}
      fields={statementFields(choices)}
      institutions={statementInstitutions(choices)}
      modes={importModes}
      oneOf={accountGroups}
      previewAmounts={previewAmounts}
      {...props}
    />
  );
}

export type TransactionsPageProps = {
  scope: DataScope;
  onWrite: () => void;
};

export function TransactionsPage({ scope, onWrite }: TransactionsPageProps) {
  const config = useMemo(() => transactionsConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
