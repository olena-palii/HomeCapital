import { useState } from 'react';
import type { ReactNode } from 'react';
import { RefreshCw, SquarePen, Trash2 } from 'lucide-react';
import { Button, ToggleGroup } from '../components/base';
import { DataTable, DataToolbar, FilterGroup, Pagination } from '../components/data';
import type { Column, Selection, Sort } from '../components/data';
import { formatAmount } from '../format/formatters';

type Expense = {
  id: number;
  date: string;
  amount: number | null;
  currency: string;
  category: string;
  mandatory: boolean;
  regular: boolean;
  description: string;
};

const expenseColumns: Column<Expense>[] = [
  { id: 'date', header: 'Date', kind: 'date', sortable: true },
  { id: 'amount', header: 'Amount', kind: 'amount', sortable: true },
  { id: 'currency', header: 'Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
  { id: 'category', header: 'Category', kind: 'badge', sortable: true },
  { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
  { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
  { id: 'description', header: 'Description', kind: 'longText', sortable: true },
];

const categories = ['Food', 'Transport', 'Household goods, repairs, and everything else for the apartment', 'Health'];
const descriptions = ['Weekly shop at the market and the supermarket', 'Bus pass', 'New lamp', ''];

/** 23 sample expenses: every kind of cell, a long category name, a long description, and one unconverted amount. */
const expenses: Expense[] = Array.from({ length: 23 }, (_, index) => ({
  id: index + 1,
  date: `2026-${String((index % 11) + 1).padStart(2, '0')}-${String((index % 27) + 1).padStart(2, '0')}`,
  amount: index === 4 ? null : ((index * 7919) % 150000) + 12.5,
  currency: ['EUR', 'UAH', 'USD'][index % 3],
  category: categories[index % categories.length],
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
                <FilterGroup title="Mandatory">
                  <ToggleGroup
                    type="single"
                    value={filters.mandatory}
                    onChange={(mandatory) => changeFilters({ mandatory })}
                    options={yesNo}
                  />
                </FilterGroup>
                <FilterGroup title="Regular">
                  <ToggleGroup
                    type="single"
                    value={filters.regular}
                    onChange={(regular) => changeFilters({ regular })}
                    options={yesNo}
                  />
                </FilterGroup>
                <FilterGroup title="Currency">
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

/** A state of the table with its name above it. */
function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <p className="font-label text-text-secondary">{title}</p>
      {children}
    </div>
  );
}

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

/** The data table, its toolbar, and the pagination row in every state. */
export function TableExamples() {
  return (
    <div className="flex w-full flex-col gap-6">
      <WorkingTable />
      <Example title="Toolbar without filters and selection">
        <ReadOnlyToolbar />
      </Example>
      {/* 0, 1, and 5 rows take the same height. */}
      <Example title="No rows">
        <StillTable label="No rows" columns={expenseColumns} rows={[]} />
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
      <Example title="Wider than its place">
        <div className="w-[480px]">
          <StillTable label="Narrow" columns={expenseColumns} rows={expenses.slice(0, 3)} />
        </div>
      </Example>
      <Example title="Colors">
        <StillTable label="Colors" columns={categoryColumns} rows={sampleCategories} />
      </Example>
    </div>
  );
}
