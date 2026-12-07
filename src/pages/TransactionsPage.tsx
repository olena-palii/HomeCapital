import { useEffect, useMemo, useState } from 'react';
import type {
  InstitutionDto,
  Result,
  StatementImportOptions,
  StatementImportResult,
  StatementOperation,
  StatementStep,
  TimeZoneChoice,
  TransactionHistoryEntry,
  TransactionStatus,
} from '@services';
import { SearchMultiSelect, SearchSelect, ToggleGroup } from '../components/base';
import { FilterGroup, FormatEditor, StatementWizard, TransactionStatusBadge } from '../components/data';
import type {
  Column,
  FormatEditorProps,
  HistoryEntry,
  ImportOutcome,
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
import { institutionOption, institutionsByName, kindIcons } from './accounts/institutions';
import { AmountRangeFilter } from './shared/AmountRangeFilter';
import { amountRangeQuery } from './shared/amount-range';
import type { AmountRangeText } from './shared/amount-range';
import { CurrencyFilter } from './shared/CurrencyFilter';
import { currencyControl, isCurrencyKey } from './shared/currencyControl';
import { LinkedRecords } from './transactions/LinkedRecords';
import { alsoDeletes } from './transactions/links';

/** A row of the table, as `transactions.list` answers it. */
type TransactionRow = Awaited<ReturnType<typeof window.api.transactions.list>>['items'][number];
type TransactionPage = Awaited<ReturnType<typeof window.api.transactions.list>>;

/** Money in, money out: the sign of the amount. */
type Flow = 'in' | 'out';

/** The filters of the page (user-interface.md 5.19). */
type TransactionFilter = AccountFilter & {
  flow: Flow[];
  original_amount: AmountRangeText;
  original_currency: string[];
  bank_status: string[];
  /** The statement imports that wrote the transactions; set by the filter Statement or by a link of Statements. */
  statement_import_id: string[];
  /** Read only with a statement: the transactions it wrote so. */
  operation: StatementOperation[];
  /** Pending, Approved, or Ignored; on Reconciliation the tab sets it. */
  status: TransactionStatus[];
};

/** The lists of the page: the accounts with those of the transactions, the institutions, and the stored values. */
type TransactionChoices = AccountChoices & {
  institutions: InstitutionDto[];
  originalCurrencies: string[];
  statuses: string[];
  statementImports: { id: number; file_name: string; imported_at: number }[];
};

/** The import fields set by hand: the institution and the account, as ids. */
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

const operationOptions: { value: StatementOperation; label: string }[] = [
  { value: 'created', label: 'Created' },
  { value: 'updated', label: 'Updated' },
  { value: 'changed', label: 'Changed' },
];

/** The answer to the question of unknown account numbers that creates an account for each. */
const CREATE = 'create';

/** The value of the option of no account of the file in the account control of the statement wizard. */
const NO_ACCOUNT = '-';

/** How many unknown account numbers the question names before it counts the rest. */
const NAMED = 5;

/** The account of a transaction as the table shows it; in the details panel one part of it, laid out as text. */
function accountOf(row: TransactionRow, show?: 'institution' | 'account') {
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

/** A value the details panel shows only when the transaction has it. */
const valueOrNone = (value: string | null | undefined) => (value === null || value === undefined ? null : value);

/** An amount the details panel shows only when the transaction has it. */
const amountOrNone = (value: number | null | undefined) =>
  value === null || value === undefined ? null : formatAmount(value);

/** The currency of the commission: its own, or else that of the transaction; none without a commission. */
const commissionCurrency = (row: TransactionRow) =>
  row.bank_commission_amount === null ? null : (row.bank_commission_currency ?? row.original_currency);

/** A text column of a value from the file, hidden until ticked in Columns. */
const textColumn = (id: keyof TransactionRow, header: string): Column<TransactionRow> => ({
  id,
  header,
  kind: 'text',
  sortable: true,
  hidden: true,
  detail: (row) => valueOrNone(row[id] as string | null),
});

/** An amount column of a value from the file, hidden until ticked in Columns. */
const amountColumn = (id: keyof TransactionRow, header: string): Column<TransactionRow> => ({
  id,
  header,
  kind: 'amount',
  sortable: true,
  hidden: true,
  detail: (row) => amountOrNone(row[id] as number | null),
});

/**
 * The columns of the page: those of user-interface.md 5.19 shown, every other field hidden until ticked. Amount and
 * Currency follow the amounts toggle of the header; the details always show the amount as entered.
 */
const columns: Column<TransactionRow>[] = [
  { id: 'date', header: 'Date', kind: 'date', sortable: true },
  { ...textColumn('time', 'Time'), kind: 'text' },
  // What the file wrote, before the date and the time were read in the time zone of its format.
  {
    ...textColumn('bank_date', 'Bank Date'),
    kind: 'date',
    // The details name them only where they differ from the date and the time in UTC.
    detail: (row) => (row.bank_date === row.date ? null : formatDate(row.bank_date)),
  },
  {
    ...textColumn('bank_time', 'Bank Time'),
    kind: 'text',
    detail: (row) => (row.bank_time === row.time ? null : row.bank_time),
  },
  {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    sortBy: 'account_id',
    value: (row) => row.account_name,
    // Everything that names the account, so an exported file is imported back into the same accounts.
    exportColumns: [
      { id: 'institution', header: 'Institution' },
      { id: 'account_type', header: 'Account Type' },
      { id: 'account', header: 'Account Name' },
      { id: 'last_four', header: 'Last Four Digits' },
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
    // Named so in a file, so converted amounts are never imported as entered ones by accident.
    exportHeader: 'Converted Amount',
    kind: 'amount',
    sortable: true,
    value: (row) => row.amount ?? null,
    // With original amounts, and always in the details, the amount as entered.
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
    // A commission the file gives without a currency is in the currency of the transaction.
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

/** A value an import wrote, as the column of its field shows it; an empty value as an em dash. */
function historyValue(field: string, value: unknown): string {
  if (isEmpty(value)) return '—';
  if (typeof value === 'string') return value;
  if (typeof value !== 'number') return JSON.stringify(value);
  const column = columns.find((candidate) => candidate.id === field || candidate.original?.id === field);
  return column?.kind === 'rate' ? formatRate(value) : formatAmount(value);
}

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

/** The name of a field in the history: the header of its column, the amount and the currency as entered. */
function historyField(field: string): string {
  const column = columns.find((candidate) => candidate.id === field || candidate.original?.id === field);
  return column?.original?.id === field ? column.original.header : (column?.header ?? field);
}

/** The writes of a transaction as the History section of its details shows them. */
function historyOf(entries: TransactionHistoryEntry[]): HistoryEntry[] {
  return entries.map((entry) => ({
    key: String(entry.statement_import_id),
    title: entry.file_name,
    time: formatDateTime(entry.imported_at),
    operation: operationOptions.find((option) => option.value === entry.operation)?.label ?? entry.operation,
    changes: entry.changes.map((change) => ({
      field: historyField(change.field),
      before: isEmpty(change.before) ? null : historyValue(change.field, change.before),
      after: historyValue(change.field, change.after),
    })),
  }));
}

/** The names of the import fields, as the wizard lists them. */
const importLabels: Record<string, string> = {
  institution_id: 'Institution',
  account_id: 'Account',
  account_number: 'Account Number',
  date: 'Date',
  time: 'Time (if separate)',
  original_amount: 'Amount',
  original_currency: 'Currency',
  ...Object.fromEntries(
    columns.filter((column) => column.id.startsWith('bank_')).map((column) => [column.id, column.header]),
  ),
  bank_description: 'Description',
};

/** Other headers a field of a statement is mapped from when no column has its key or name. */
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

/** The fields of the account of a statement, in every mode. */
const accountFields = ['institution_id', 'account_id', 'account_number'];

/** The fields every statement has: the date, the amount, and the description. */
const bankMain = ['date', 'time', 'original_amount', 'original_currency', 'bank_description'];

/** The fields of a trade of a broker or a crypto exchange: the main fields with its direction, its asset, its quantity, and its price. */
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

/** The kind of the institutions of each mode of the import. */
const modeKinds: Record<string, InstitutionDto['kind']> = { bank: 'bank', broker: 'broker', crypto: 'exchange' };

/** What Map asks while a statement has neither an account set by hand nor a column of account numbers. */
const accountMessage = 'Please map account through Account or Account Number';

/** What a statement needs besides the required fields: an account set by hand or a column of account numbers. */
const accountNeeds = [[{ name: 'account', fields: ['account_id', 'account_number'] }]];

/** The fields of a transaction in the order of the table, without the account. */
const tableOrder = columns
  .map((column) => column.original?.id ?? column.id)
  // The date and the time the file wrote are set by the import, never mapped.
  .filter((id) => !['account', 'bank_date', 'bank_time'].includes(id));

/** The sections of a mode: the account, the main fields, and every other field in Other, in the order of the table. */
const sectionsOf = (main: string[]) => [
  { name: 'Account', fields: accountFields },
  { name: 'Main', fields: main },
  { name: 'Other', fields: tableOrder.filter((id) => !main.includes(id)) },
];

/** A mode of the import: a statement needs an account besides the required fields. */
const modeOf = (key: string, label: string, main: string[]): ImportMode => ({
  key,
  label,
  fields: [],
  sections: sectionsOf(main),
  needs: accountNeeds,
  message: accountMessage,
});

/** The three kinds of statements: of a bank, of a broker, and of a crypto exchange. */
const importModes: ImportMode[] = [
  modeOf('bank', 'Bank', bankMain),
  modeOf('broker', 'Broker', tradeMain),
  modeOf('crypto', 'Crypto', tradeMain),
];

/** The optional import fields: every field of the modes but the required ones. */
const optionalImport = [
  ...new Set(importModes.flatMap((mode) => (mode.sections ?? []).flatMap((each) => each.fields))),
].filter((key) => !['institution_id', 'date', 'original_amount'].includes(key));

/** The question of account numbers no account has: the column, the first numbers, and how many others. */
function unknownQuestion({ column, values }: NonNullable<StatementImportResult['unknownAccounts']>) {
  const rest = values.length - NAMED;
  const named = values.slice(0, NAMED).join(', ');
  return {
    title: `${values.length === 1 ? 'An account number matches' : `${values.length} account numbers match`} no account`,
    lines: [`${column}: ${named}${rest > 0 ? `, ... and ${rest} more` : ''}`, 'Create an account for each of them?'],
    confirm: 'Create accounts',
    cancel: 'Cancel',
    answer: CREATE,
  };
}

/** The result of a statement import as the wizard shows it. */
function outcomeOf(result: StatementImportResult): StatementImportResult & ImportOutcome {
  if (result.unknownAccounts) return { ...result, question: unknownQuestion(result.unknownAccounts) };
  return {
    ...result,
    counts: [
      { count: result.updated, noun: 'record', verb: 'updated' },
      { count: result.changed, noun: 'record', verb: 'changed' },
      { count: result.accountsCreated, noun: 'account', verb: 'created' },
    ],
    downloads: [{ kind: 'changed', label: 'Changed Rows', rows: result.changedRows }],
  };
}

/** The data of a result, or its issues as the error of the wizard. */
function dataOf<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('\n'));
  return result.data;
}

/** The controls of the import values set by hand: the institution of the kind of the mode, then an account of it. */
const importControls = {
  institution_id: (page: { choices: Partial<TransactionChoices> }): ValueControl => {
    /** The institutions of the kind of the mode. */
    const ofMode = (mode: string | undefined) =>
      (page.choices.institutions ?? []).filter((institution) => !mode || institution.kind === modeKinds[mode]);
    /** The institution held, while it is of the kind of the mode; none once another mode is shown. */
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
    /** The accounts of the institution set by hand, of every type. */
    const ofInstitution = (values: Record<string, unknown>) =>
      (page.choices.accounts ?? []).filter((account) => String(account.institution_id) === values.institution_id);
    /** The account held, while it is one of those; none once another institution is set. */
    const held = (value: unknown, values: Record<string, unknown>) =>
      ofInstitution(values).some((account) => String(account.id) === value) ? String(value) : '';
    return {
      start: '',
      // The statement wizard asks for an option of no account first: the rows name their accounts.
      render: ({ value, onChange, values, none }) => (
        <SearchSelect
          label="Account"
          value={held(value, values) || (none ? NO_ACCOUNT : undefined)}
          onChange={(next) => onChange(next === NO_ACCOUNT ? '' : next)}
          options={[
            ...(none ? [{ value: NO_ACCOUNT, label: none }] : []),
            ...ofInstitution(values).map((account) => accountOption(account)),
          ]}
          placeholder="Select account..."
          searchPlaceholder="Search account..."
        />
      ),
      text: held,
      // The steps list of the statement wizard names an account by its name and its last four digits.
      short: (text) => {
        const account = (page.choices.accounts ?? []).find((each) => String(each.id) === text);
        return account ? `${account.name}${account.last_four ? ` •• ${account.last_four}` : ''}` : text;
      },
    };
  },
};

/** The description of the page. */
type TransactionConfig = DataPageConfig<
  TransactionRow,
  TransactionFilter,
  TransactionValues,
  ListPage<TransactionRow> & TransactionPage,
  object,
  TransactionChoices
>;

/** The config of the table of transactions: the rows, the columns, the lists, and the filters. */
export type TransactionTable = Pick<
  TransactionConfig,
  'list' | 'filledColumns' | 'query' | 'defaultSort' | 'columns' | 'choices'
> & { filters: NonNullable<TransactionConfig['filters']> };

/**
 * The table of transactions, as Transactions shows it and Reconciliation shares it (user-interface.md 5.19): the
 * columns, the search, the lists, and the filters. Reconciliation leaves out the filter Status, which its tabs stand
 * for.
 * @param withStatus - whether the table has the filter Status.
 */
// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation shows the table of the page.
export function transactionTable(withStatus: boolean): TransactionTable {
  return {
    list: (request) => window.api.transactions.list(request as never),
    // Columns with data: the page has many columns, and a statement fills only some of them.
    filledColumns: (query) => window.api.transactions.filledColumns(query),
    query: (
      {
        institution_id,
        account_type,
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
      account_type,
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
      usedAccounts: () => window.api.transactions.options('account_id'),
      institutions: () => window.api.institutions.choices(),
      originalCurrencies: () => window.api.transactions.originalCurrencies(),
      statuses: () => window.api.transactions.options('bank_status'),
      statementImports: () => window.api.statementImports.choices(),
    },
    filters: {
      defaults: {
        institution_id: [],
        account_type: [],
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
                // Without a statement the operation means nothing: it goes with it.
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
                  // The date and the time one under another, so a long file name has more room.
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

/** The description of the page (user-interface.md 5.19). */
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
    // The statements: the records made of the transaction are its Linked Records.
    relations: async (id) =>
      (await window.api.transactions.relations(id)).filter((relation) => relation.table === 'statement_imports'),
    relationFilters: { statement_imports: (id) => ({ transaction_id: [String(id)] }) },
    history: async (id) => historyOf(await window.api.transactions.history(id)),
    // Read only here: each record opens on its own page; records are made and changed on Reconciliation.
    extra: (row, page) => <LinkedRecords id={row.id} version={page.answer} />,
  },
  // The records made of the transactions go with them.
  deleteNote: async (selection) => alsoDeletes(await window.api.transactions.relations(selection as never)),
  rowName: (row) => `${formatDate(row.date)} ${formatAmount(row.original_amount)} ${row.original_currency}`,
  // A transaction is never edited: the page has no Add, Edit, or Bulk Update, and no fields of a dialog.
  fields: [],
  // The deleted rows are answered as stored, without the columns of the list.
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

/** The mode of the statement wizard for each kind of institution. */
const modeOfKind = Object.fromEntries(Object.entries(modeKinds).map(([mode, kind]) => [kind, mode]));

/** The groups of fields that name the account of a row, of which every step gives one while the file has none. */
const accountGroups = [{ name: 'account', fields: ['account_id', 'account_number'] }];

/** The flags of the statement wizard on the fields of a statement: the institution, the account, and the currency. */
const flagged = (fields: WizardField[]): WizardField[] =>
  fields.map((field) => ({
    ...field,
    institution: field.key === 'institution_id' || undefined,
    account: field.key === 'account_id' || undefined,
    currency: field.key === 'original_currency' || undefined,
  }));

/**
 * The fields of a statement as the format editor shows them, with the controls of the institution and the account,
 * as the import of the page gives them to the statement wizard.
 * @param choices - the institutions and the accounts.
 */
function statementFields(choices: Partial<Pick<TransactionChoices, 'institutions' | 'accounts'>>): WizardField[] {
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

/**
 * The institutions as the statement wizard and the format editor list them: with the icon and the mode of their kind.
 * @param choices - the institutions.
 */
function statementInstitutions(choices: Partial<Pick<TransactionChoices, 'institutions'>>) {
  return (choices.institutions ?? []).map((institution) => ({
    id: institution.id,
    name: institution.name,
    icon: kindIcons[institution.kind],
    mode: modeOfKind[institution.kind],
  }));
}

/**
 * A step as the import of transactions takes it: without the column of the institution, which the wizard sets by
 * hand in every step and the import takes as an option.
 * @param step - the rows and columns of a step as the wizard hands them.
 */
function withoutInstitution(step: StepRows): StatementStep {
  const [header = []] = step.rows;
  const keep = header.map((name) => step.columns[name] !== 'institution_id');
  return {
    name: step.name,
    rows: step.rows.map((row) => row.filter((_, index) => keep[index])),
    columns: Object.fromEntries(Object.entries(step.columns).filter(([, key]) => key !== 'institution_id')),
  };
}

/**
 * The institution the wizard set by hand in every step: the cell of its column in the first row of a step.
 * @param steps - the rows and columns of the steps as the wizard hands them.
 */
function institutionOf(steps: StepRows[]): number {
  for (const step of steps) {
    const at = (step.rows[0] ?? []).findIndex((name) => step.columns[name] === 'institution_id');
    if (at >= 0 && step.rows[1]) return Number(step.rows[1][at]);
  }
  return Number.NaN;
}

/**
 * The import of a statement on the page: the statement wizard with the stored formats, read again after one is
 * saved (user-interface.md 5.19).
 */
function StatementImport({ fields, choices, onImported, onDownload, onClose }: ImportDialogProps<TransactionChoices>) {
  const [formats, setFormats] = useState<StoredFormat[] | null>(null);
  const [zones, setZones] = useState<{ choices: TimeZoneChoice[]; local: string } | null>(null);
  const load = () => window.api.statementFormats.all().then(setFormats);
  useEffect(() => {
    void window.api.statementFormats.all().then(setFormats);
    void Promise.all([window.api.timeZones.choices(), window.api.timeZones.local()]).then(([choices, local]) =>
      setZones({ choices, local }),
    );
  }, []);
  if (!formats || !zones) return null;
  return (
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
      confirmValues={async (steps): Promise<Record<string, string>> => {
        const dates = await window.api.transactions.statementDates(steps.map(withoutInstitution));
        return dates ? { period_from: dates.from, period_to: dates.to } : {};
      }}
      onImport={async (steps, more) => {
        const options: StatementImportOptions = {
          institution_id: institutionOf(steps),
          ...(more.account === undefined ? {} : { account_id: Number(more.account) }),
          file_name: more.fileName,
          period: { from: more.values.period_from || undefined, to: more.values.period_to || undefined },
          ...(more.formatId === undefined ? {} : { format_id: more.formatId }),
          time_zone: more.timeZone,
          ...(more.answer === CREATE ? { unknownAccounts: 'create' as const } : {}),
        };
        try {
          return outcomeOf(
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
  );
}

/**
 * A format without the accounts its steps set that no longer exist: such a step shows its account empty, to be chosen
 * again, as the import refuses it.
 * @param format - the format.
 * @param accounts - every account.
 */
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

/**
 * The format editor with the fields of a statement, the institutions with their modes, and the groups of the account,
 * as the import of the page gives them to the statement wizard: for the page Statement Formats.
 */
export function StatementFormatEditor({
  choices,
  format,
  ...props
}: Omit<FormatEditorProps, 'fields' | 'institutions' | 'modes' | 'oneOf'> & {
  /** The institutions and the accounts. */
  choices: Partial<Pick<TransactionChoices, 'institutions' | 'accounts'>>;
}) {
  return (
    <FormatEditor
      {...(format ? { format: withKnownAccounts(format, choices.accounts ?? []) } : {})}
      fields={statementFields(choices)}
      institutions={statementInstitutions(choices)}
      modes={importModes}
      oneOf={accountGroups}
      {...props}
    />
  );
}

export type TransactionsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Statements → Transactions (user-interface.md 5.19). */
export function TransactionsPage({ scope, onWrite }: TransactionsPageProps) {
  const config = useMemo(() => transactionsConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
