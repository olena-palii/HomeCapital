import { useState } from 'react';
import { ArrowDown, ArrowUp, Banknote, CreditCard, Link2, RefreshCw, SquarePen, Trash2, Unlink2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button, RowIconButton, StatusBadge, Switch, SyncBadge, ToggleGroup, TotalCard } from '../../components/base';
import {
  DataTable,
  DataToolbar,
  DetailsPanel,
  FeesSection,
  FilterGroup,
  ForSection,
  Pagination,
} from '../../components/data';
import type { Column, Selection, Sort } from '../../components/data';
import { formatAmount } from '../../format/formatters';
import { Example, Section } from '../chrome';
import type { SyncBadgeState } from '../../components/base';

type Expense = {
  id: number;
  date: string;
  amount: number | null;
  currency: string;
  category: string;
  /** None for Unknown, which shows no dot. */
  category_color: string | null;
  /** A value of a fixed list, told by its icon; Unknown has none. */
  payment: string;
  mandatory: boolean;
  regular: boolean;
  description: string;
};

/** The icons of the sample values of a fixed list. */
const paymentIcons: Record<string, LucideIcon> = { Card: CreditCard, Cash: Banknote };

const expenseColumns: Column<Expense>[] = [
  { id: 'date', header: 'Date', kind: 'date', sortable: true },
  { id: 'amount', header: 'Amount', kind: 'amount', sortable: true },
  { id: 'currency', header: 'Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
  { id: 'category', header: 'Category', kind: 'badge', sortable: true, color: (row) => row.category_color },
  // A fixed list needs no room for the names a user gives: the column is as wide as its longest value.
  {
    id: 'payment',
    header: 'Payment',
    kind: 'badge',
    sortable: true,
    icon: (row) => paymentIcons[row.payment],
    minWidth: 'min-w-24',
  },
  { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
  { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
  { id: 'description', header: 'Description', kind: 'longText', sortable: true },
];

/** Sample categories with their colors; Unknown has none, so its badge shows no dot. */
const categories: { name: string; color: string | null }[] = [
  { name: 'Food', color: '#16a34a' },
  { name: 'Transport', color: '#2563eb' },
  { name: 'Household goods, repairs, and everything else for the apartment', color: '#f59e0b' },
  { name: 'Health', color: '#dc2626' },
  { name: 'Unknown', color: null },
];
const descriptions = ['Weekly shop at the market and the supermarket', 'Bus pass', 'New lamp', ''];

/** 23 sample expenses: every kind of cell, a long category name, a long description, and one unconverted amount. */
const expenses: Expense[] = Array.from({ length: 23 }, (_, index) => ({
  id: index + 1,
  date: `2026-${String((index % 11) + 1).padStart(2, '0')}-${String((index % 27) + 1).padStart(2, '0')}`,
  amount: index === 4 ? null : ((index * 7919) % 150000) + 12.5,
  currency: ['EUR', 'UAH', 'USD'][index % 3],
  category: categories[index % categories.length].name,
  category_color: categories[index % categories.length].color,
  payment: ['Card', 'Cash', 'Unknown'][index % 3],
  mandatory: index % 2 === 0,
  regular: index % 3 === 0,
  description: descriptions[index % descriptions.length],
}));

/** The rows sorted as the backend would: unconverted amounts last. */
function sortRows(rows: Expense[], sort: Sort | undefined): Expense[] {
  if (!sort) return rows;
  const key = sort.column as keyof Expense;
  const sign = sort.order === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const [x, y] = [a[key], b[key]];
    if (x === null) return 1;
    if (y === null) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

type YesNo = 'all' | 'yes' | 'no';
type Filters = { mandatory: YesNo; regular: YesNo; currencies: string[] };

const noFilters: Filters = { mandatory: 'all', regular: 'all', currencies: [] };
const yesNo = [
  { value: 'all' as const, label: 'All' },
  { value: 'yes' as const, label: 'Yes' },
  { value: 'no' as const, label: 'No' },
];
const currencyOptions = ['EUR', 'UAH', 'USD'].map((code) => ({ value: code, label: code }));
const nothingSelected: Selection = { all: false, ids: [] };

/** Whether a flag passes an All / Yes / No filter. */
const passes = (filter: YesNo, flag: boolean) => filter === 'all' || (filter === 'yes') === flag;

/** The expenses that match the search and the filters, as the backend would find them. */
function findRows(search: string, filters: Filters): Expense[] {
  const text = search.toLowerCase();
  return expenses.filter(
    (expense) =>
      [expense.date, expense.currency, expense.category, expense.description].some((value) =>
        value.toLowerCase().includes(text),
      ) &&
      passes(filters.mandatory, expense.mandatory) &&
      passes(filters.regular, expense.regular) &&
      (filters.currencies.length === 0 || filters.currencies.includes(expense.currency)),
  );
}

/**
 * A data table with its toolbar that searches, filters, sorts, selects, and pages its sample expenses in memory, as a
 * data page will with the backend.
 */
function WorkingTable() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(noFilters);
  const [hidden, setHidden] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort | undefined>({ column: 'date', order: 'desc' });
  const [selection, setSelection] = useState<Selection>(nothingSelected);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [done, setDone] = useState<string>();
  const found = findRows(search, filters);
  const rows = sortRows(found, sort).slice((page - 1) * pageSize, page * pageSize);
  const count = selection.all ? found.length - selection.except.length : selection.ids.length;

  /** A new search or filter starts over: no selection, the first page. */
  const startOver = () => {
    setSelection(nothingSelected);
    setPage(1);
  };
  const changeFilters = (change: Partial<Filters>) => {
    setFilters({ ...filters, ...change });
    startOver();
  };

  return (
    <div className="flex flex-col gap-4">
      <DataToolbar<Expense>
        toolbar={{
          search,
          onSearchChange: (next) => {
            setSearch(next);
            startOver();
          },
          columns: { all: expenseColumns, hidden, onChange: setHidden },
          filters: {
            content: (
              <>
                <FilterGroup title="Mandatory" changed={filters.mandatory !== 'all'}>
                  <ToggleGroup
                    type="single"
                    value={filters.mandatory}
                    onChange={(mandatory) => changeFilters({ mandatory })}
                    options={yesNo}
                  />
                </FilterGroup>
                <FilterGroup title="Regular" changed={filters.regular !== 'all'}>
                  <ToggleGroup
                    type="single"
                    value={filters.regular}
                    onChange={(regular) => changeFilters({ regular })}
                    options={yesNo}
                  />
                </FilterGroup>
                <FilterGroup title="Currency" changed={filters.currencies.length > 0}>
                  <ToggleGroup
                    type="multiple"
                    value={filters.currencies}
                    onChange={(currencies) => changeFilters({ currencies })}
                    options={currencyOptions}
                  />
                </FilterGroup>
              </>
            ),
            changed: JSON.stringify(filters) !== JSON.stringify(noFilters),
            onReset: () => changeFilters(noFilters),
          },
        }}
        selectionToolbar={{
          selection,
          total: found.length,
          onChange: setSelection,
          actions: (
            <>
              <Button variant="accent" icon={SquarePen} toolbar onClick={() => setDone(`Update: ${count}`)}>
                Update
              </Button>
              <Button variant="danger" icon={Trash2} toolbar onClick={() => setDone(`Delete: ${count}`)}>
                Delete
              </Button>
            </>
          ),
        }}
      />
      <DataTable
        label="Expenses"
        columns={expenseColumns}
        rows={rows}
        sort={sort}
        onSortChange={setSort}
        total={found.length}
        selection={selection}
        onSelectionChange={setSelection}
        hidden={hidden}
        onEdit={(row) => setDone(`Edit: ${row.date} ${row.amount === null ? '' : formatAmount(row.amount)}`)}
        onDelete={(row) => setDone(`Delete: ${row.date} ${row.amount === null ? '' : formatAmount(row.amount)}`)}
      />
      <Pagination
        page={page}
        pageSize={pageSize}
        total={found.length}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
      {done && <p className="font-body text-text">{done}</p>}
    </div>
  );
}

type Category = { id: number; name: string; color: string };

const categoryColumns: Column<Category>[] = [
  { id: 'name', header: 'Name', kind: 'text' },
  { id: 'color', header: 'Color', kind: 'color' },
];

const sampleCategories: Category[] = [
  { id: 1, name: 'Food', color: '#2563eb' },
  { id: 2, name: 'Transport', color: '#16a34a' },
  { id: 3, name: 'Health', color: '#dc2626' },
];

type Rate = { id: number; date: string; from: string; to: string; rate: number };

const rateColumns: Column<Rate>[] = [
  { id: 'date', header: 'Date', kind: 'date' },
  { id: 'from', header: 'From', kind: 'text' },
  { id: 'to', header: 'To', kind: 'text' },
  { id: 'rate', header: 'Rate', kind: 'rate' },
];

/** Rates of very different sizes: a small one cut to six decimals, a large one with a thousands separator. */
const sampleRates: Rate[] = [
  { id: 1, date: '2026-11-20', from: 'UAH', to: 'EUR', rate: 0.02044872 },
  { id: 2, date: '2026-11-20', from: 'EUR', to: 'UAH', rate: 48.9 },
  { id: 3, date: '2026-11-20', from: 'EUR', to: 'KRW', rate: 1234.5 },
];

const ignore = () => {};
const nothing: Selection = { all: false, ids: [] };

/** A table that does nothing on clicks, to show one state. */
function StillTable<TRow extends { id: number }>(props: {
  label: string;
  columns: Column<TRow>[];
  rows: TRow[];
  loading?: boolean;
  error?: boolean;
}) {
  return (
    <DataTable<TRow>
      {...props}
      total={props.rows.length}
      onSortChange={ignore}
      selection={nothing}
      onSelectionChange={ignore}
      onEdit={ignore}
    />
  );
}

type Currency = {
  id: number;
  code: string;
  name: string;
  default: boolean;
  status: SyncBadgeState | null;
  syncing?: boolean;
};

/** A column whose cells are switches, as the default toggle of the Currencies page. */
const currencyColumns: Column<Currency>[] = [
  {
    id: 'default',
    header: 'Default',
    kind: 'flag',
    render: (row) => (
      <Switch
        checked={row.default}
        aria-label={row.default ? 'Remove from default currencies' : 'Add to default currencies'}
        tooltip={row.default ? 'Remove from default currencies' : 'Add to default currencies'}
        onChange={ignore}
      />
    ),
  },
  {
    id: 'order',
    header: 'Order',
    kind: 'buttons',
    render: (row) =>
      row.default && (
        <div className="flex gap-1">
          <RowIconButton icon={ArrowUp} label="Move up" frame="bordered" />
          <RowIconButton icon={ArrowDown} label="Move down" frame="bordered" />
        </div>
      ),
  },
  { id: 'code', header: 'Code', kind: 'text' },
  { id: 'name', header: 'Name', kind: 'text' },
  {
    id: 'status',
    header: 'Status',
    kind: 'status',
    render: (row) => row.status && <SyncBadge state={row.status} syncing={row.syncing} variant="dot" />,
  },
];

const sampleCurrencies: Currency[] = [
  { id: 1, code: 'EUR', name: 'Euro', default: true, status: 'synced' },
  { id: 2, code: 'USD', name: 'US Dollar', default: true, status: 'outdated' },
  { id: 3, code: 'UAH', name: 'Ukrainian Hryvnia', default: true, status: 'missing', syncing: true },
  { id: 4, code: 'GBP', name: 'Pound Sterling', default: false, status: 'missing' },
  { id: 5, code: 'JPY', name: 'Yen', default: false, status: null },
];

/** A toolbar as on a page without filters and row selection, with its own control on the right. */
function ReadOnlyToolbar() {
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState<string[]>([]);
  return (
    <DataToolbar<Category>
      toolbar={{
        search,
        onSearchChange: setSearch,
        columns: { all: categoryColumns, hidden, onChange: setHidden },
        actions: (
          <Button variant="success" icon={RefreshCw} toolbar>
            Sync rates
          </Button>
        ),
      }}
    />
  );
}

/** Total blocks with and without unconverted warnings. */
export function TotalBlockPage() {
  return (
    <Section title="Total block">
      {/* Without the warning on the first row, with it on the second. */}
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-12">
          <TotalCard
            title="Total Expenses"
            amount={32919.92}
            currency="EUR"
            currencySymbol="€"
            count={248}
            unconverted={0}
            footer="2025 · EUR · Table in converted currency"
            className="min-w-80 self-start"
          />
          <TotalCard
            title="Total Expenses"
            amount={120}
            currency="EUR"
            currencySymbol="€"
            count={1}
            unconverted={0}
            footer="2025 · EUR · Table in converted currency"
            className="min-w-80 self-start"
          />
          <TotalCard
            title="Total Expenses"
            amount={0}
            currency="EUR"
            currencySymbol="€"
            count={0}
            unconverted={0}
            footer="2025 · EUR · Table in converted currency"
            className="min-w-80 self-start"
          />
        </div>
        <div className="flex flex-wrap gap-12">
          <TotalCard
            title="Total Expenses"
            amount={32799.92}
            currency="EUR"
            currencySymbol="€"
            count={248}
            unconverted={1}
            footer="2025 · EUR · Table in converted currency"
            className="min-w-80 self-start"
          />
          <TotalCard
            title="Total Expenses"
            amount={31540.4}
            currency="EUR"
            currencySymbol="€"
            count={248}
            unconverted={3}
            footer="2025 · EUR · Table in original currency"
            className="min-w-80 self-start"
          />
        </div>
        {/* A total that counts the buys, not every matching record. */}
        <div className="flex flex-wrap gap-12">
          <TotalCard
            title="Total Buy"
            amount={15200}
            currency="EUR"
            currencySymbol="€"
            count={3}
            unconverted={0}
            noun="matching buy"
            footer="All years · EUR · Table in converted currency"
            className="min-w-80 self-start"
          />
        </div>
      </div>
    </Section>
  );
}

/** The data table, its toolbar, and the pagination row in every state. */
export function DataTablePage() {
  return (
    <Section title="Data table">
      <div className="flex w-full flex-col gap-6">
        <WorkingTable />
        <Example title="Toolbar without filters and selection">
          <ReadOnlyToolbar />
        </Example>
        {/* 0, 1, and 5 rows take the same height. */}
        <Example title="No rows">
          <StillTable label="Expenses" columns={expenseColumns} rows={[]} />
        </Example>
        <Example title="Load error">
          <StillTable label="Load error" columns={expenseColumns} rows={[]} error />
        </Example>
        <Example title="One row">
          <StillTable label="One row" columns={expenseColumns} rows={expenses.slice(0, 1)} />
        </Example>
        <Example title="Five rows">
          <StillTable label="Five rows" columns={expenseColumns} rows={expenses.slice(0, 5)} />
        </Example>
        {/* Always loading, so the spinner stays on after its delay. */}
        <Example title="Loading the first rows">
          <StillTable label="Loading first rows" columns={expenseColumns} rows={[]} loading />
        </Example>
        <Example title="Loading over rows">
          <StillTable label="Loading over rows" columns={expenseColumns} rows={expenses.slice(0, 3)} loading />
        </Example>
        <Example title="Without selection and edit">
          <DataTable<Currency>
            label="Currencies"
            columns={currencyColumns}
            rows={sampleCurrencies}
            total={sampleCurrencies.length}
            onSortChange={ignore}
          />
        </Example>
        <Example title="Colors">
          <StillTable label="Colors" columns={categoryColumns} rows={sampleCategories} />
        </Example>
        <Example title="Rates">
          <StillTable label="Rates" columns={rateColumns} rows={sampleRates} />
        </Example>
      </div>
    </Section>
  );
}

/** The details panel of a record: with relations, without them, and with a section of its own. */
export function DetailsPanelPage() {
  return (
    <Section title="Details panel">
      <div className="flex w-full flex-col gap-6">
        <Example title="Details panel">
          {/* The transform makes this box the place the fixed panel lies in, as the window is in the app. */}
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Account Details"
              details={[
                { label: 'Institution', value: 'Monobank' },
                { label: 'Name', value: 'Black' },
                { label: 'Number', value: '•• 1234' },
                { label: 'Currency', value: 'Multi-currency' },
              ]}
              relations={[{ key: 'balances', label: '13 balances (UAH, USD)', onOpen: ignore }]}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel without relations">
          <div className="relative h-80 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Category Details"
              details={[{ label: 'Name', value: 'Food' }]}
              relations={[]}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel with long texts: one that fits right of its name, one under it">
          <div className="relative h-124 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Stock Details"
              details={[
                { label: 'Ticker', value: 'VWCE' },
                { label: 'Name', value: 'Vanguard All-World', longText: true },
                {
                  label: 'Description',
                  value:
                    'Vanguard FTSE All-World UCITS ETF, accumulating share class, bought through the savings plan of the broker every month.',
                  longText: true,
                },
                { label: 'Asset Class', value: 'Equity' },
              ]}
              relations={[]}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel with a status badge, two groups of values, and a button of its own">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transfer Details"
              badge={<StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />}
              details={[
                { label: 'Type', value: 'Transfer' },
                { label: 'From Institution', value: 'Monobank' },
                { label: 'From Account', value: 'Black •• 1234' },
                { label: 'Sent Amount', value: <span className="font-numeric">100.00 EUR</span> },
                { label: 'Sent Date', value: <span className="font-numeric">2026-03-10</span> },
                { divider: true },
                { label: 'To Institution', value: 'Cash' },
                { label: 'To Account', value: 'Wallet' },
                { label: 'Received Amount', value: <span className="font-numeric">2,500.00 CZK</span> },
                { label: 'Received Date', value: <span className="font-numeric">2026-03-12</span> },
              ]}
              relations={null}
              action={{ label: 'Link', icon: Link2, onClick: ignore }}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel with a button of its own alone, without relations">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Currency Details"
              details={[
                { label: 'Code', value: 'EUR' },
                { label: 'Name', value: 'Euro' },
                { label: 'Symbol', value: '€' },
                {
                  label: 'Status',
                  value: <SyncBadge state="synced" variant="dot" tooltip={['All rates are up to date.']} />,
                },
                { label: 'Rates', value: <span className="font-numeric">4,321</span> },
                { label: 'First Rate', value: <span className="font-numeric">2021-01-01</span> },
                { label: 'Last Rate', value: <span className="font-numeric">2026-03-14</span> },
              ]}
              relations={null}
              action={{ label: 'Resync', icon: RefreshCw, onClick: ignore }}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel with a section of its own">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Category Details"
              details={[
                { label: 'Name', value: 'Salary' },
                { label: 'Tax %', value: '19.5%' },
              ]}
              relations={[{ key: 'incomes', label: '24 incomes (EUR)', onOpen: ignore }]}
              section={{
                title: 'Taxes',
                emptyText: 'No taxes',
                lines: [
                  { label: '2024', value: '18%' },
                  { label: '2025', value: '19.5%' },
                ],
                onEdit: ignore,
              }}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel with the history of a record">
          <div className="relative h-140 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-10</span> },
                { label: 'Amount', value: <span className="font-numeric">-11.00</span> },
                { label: 'Currency', value: 'EUR' },
                { label: 'Description', value: 'Coffee' },
              ]}
              relations={[{ key: 'statement_imports', label: '2 statements', onOpen: ignore }]}
              history={[
                {
                  key: '2',
                  title: 'monobank-april.csv',
                  time: '2026-04-02 09:15',
                  operation: 'Changed',
                  changes: [
                    { field: 'Amount', before: '-10.00', after: '-11.00' },
                    { field: 'Bank Category', before: null, after: '5411' },
                  ],
                },
                { key: '1', title: 'monobank-march.csv', time: '2026-03-31 18:40', operation: 'Created', changes: [] },
              ]}
              onDelete={ignore}
              onClose={ignore}
            />
          </div>
        </Example>
        <Example title="Details panel with the fees of a record">
          <div className="relative h-160 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transfer Details"
              details={[
                { label: 'Type', value: 'FX' },
                { label: 'Sent Amount', value: <span className="font-numeric">1,000.00 EUR</span> },
                { label: 'Received Amount', value: <span className="font-numeric">1,080.00 USD</span> },
              ]}
              relations={null}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            >
              <FeesSection
                lines={[
                  {
                    key: 'commission-1',
                    date: '2026-03-30',
                    kind: 'Commission',
                    type: 'Banking',
                    amount: 5,
                    currency: 'EUR',
                  },
                  {
                    key: 'hidden',
                    date: '2026-04-02',
                    kind: 'Hidden fee',
                    type: null,
                    amount: 7,
                    currency: 'USD',
                    fixed: true,
                  },
                  { key: 'tax-2', date: '2026-04-02', kind: 'Tax', type: 'Tax', amount: 2.5, currency: 'USD' },
                ]}
                percent={1.4}
                onAdd={ignore}
                onRemove={ignore}
              />
            </DetailsPanel>
          </div>
        </Example>
        <Example title="Details panel of a record without fees">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Income Details"
              details={[{ label: 'Original Amount', value: <span className="font-numeric">1,500.00</span> }]}
              relations={null}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            >
              <FeesSection lines={[]} percent={null} onAdd={ignore} onRemove={ignore} />
            </DetailsPanel>
          </div>
        </Example>
        <Example title="Details panel of a commission linked to a transfer">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Commission Details"
              badge={<StatusBadge kind="success" variant="soft" icon={Link2} label="Linked" />}
              details={[{ label: 'Original Amount', value: <span className="font-numeric">5.00</span> }]}
              relations={null}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            >
              <ForSection
                record={{
                  id: 1,
                  caption: 'Transfer',
                  label: 'Monobank Black -> Wise USD',
                  parts: [
                    { date: '2026-03-30', amount: 1000, currency: 'EUR' },
                    { date: '2026-04-02', amount: 1080, currency: 'USD' },
                  ],
                }}
                onLink={ignore}
                onRemove={ignore}
              />
            </DetailsPanel>
          </div>
        </Example>
        <Example title="Details panel of a commission linked to nothing">
          <div className="relative h-120 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Commission Details"
              badge={<StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />}
              details={[{ label: 'Original Amount', value: <span className="font-numeric">5.00</span> }]}
              relations={null}
              onEdit={ignore}
              onDelete={ignore}
              onClose={ignore}
            >
              <ForSection record={null} onLink={ignore} onRemove={ignore} />
            </DetailsPanel>
          </div>
        </Example>
      </div>
    </Section>
  );
}
