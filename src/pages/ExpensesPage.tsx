import { useMemo, useState } from 'react';
import { CircleDollarSign, CircleOff, FileText, Scale } from 'lucide-react';
import type { CategoryDto, ImportResult, MovedCounts, MovedTable, Result } from '@services';
import { AlertDialog, Button, Checkbox, MultiSelect, Select, ToggleGroup } from '../components/base';
import { countOf } from '../format/formatters';
import { chartSeriesColors } from '../styles/chart-colors';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { PageBack } from './PageTitle';
import type { DataScope } from './data/useDataPage';
import { yesNoAll } from './data/options';
import { recordPage } from './data/records';
import type { CommonFilter } from './data/records';

/** The own filters of Expenses; Select and MultiSelect take strings. */
type ExpenseFilter = {
  category_id: string[];
  mandatory: 'all' | 'yes' | 'no';
  regular: 'all' | 'yes' | 'no';
  subscription: 'all' | 'yes' | 'no';
};

/** Filters and optional sort that can be pre-applied when opening Expenses (for example from a report drill-down). */
export type ExpenseInitialFilter = Partial<CommonFilter & ExpenseFilter> & {
  sort?: Sort;
};

/** The own Add / Edit values: the category as a Select value. */
type ExpenseValues = {
  category_id: string;
  mandatory: boolean;
  regular: boolean;
  subscription: boolean;
};

/** The own lists of Expenses. */
type ExpenseChoices = {
  /** Every category A→Z, then Unknown. */
  categories: CategoryDto[];
};

/** Icon of the Subscription flag: purple coin when true, muted crossed-out circle when false. */
const subscriptionIcon = (subscription: boolean) =>
  subscription ? (
    <CircleDollarSign
      role="img"
      aria-label="Yes"
      className="inline-block size-4"
      style={{ color: chartSeriesColors.subscription }}
    />
  ) : (
    <CircleOff role="img" aria-label="No" className="inline-block size-4 text-border-strong" />
  );

/** The description of the page (user-interface.md 5.1). */
const expensesConfig = () =>
  recordPage<typeof window.api.expenses, ExpenseFilter, ExpenseValues, ExpenseChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.expenses,
    title: 'Expenses',
    total: { label: 'Total Expenses' },
    recordName: 'expense',
    fileName: 'expenses',
    columns: ({ date, amount, currency, description }) => [
      date,
      amount,
      currency,
      // The backend sorts expenses by category id, not by the category name (user-interface.md 5.1).
      // A dot of the category color before its name; the backend gives Unknown none.
      {
        id: 'category',
        header: 'Category',
        kind: 'badge',
        sortable: true,
        sortBy: 'category_id',
        color: (row) => row.category_color,
      },
      { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
      { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
      {
        id: 'subscription',
        header: 'Subscription',
        kind: 'flag',
        sortable: true,
        render: (row) => subscriptionIcon(row.subscription),
        detail: (row) => (
          <span className="inline-flex items-center gap-2">
            {subscriptionIcon(row.subscription)}
            {row.subscription ? 'Yes' : 'No'}
          </span>
        ),
      },
      description,
    ],
    choices: {
      // A→Z, then the built-in Unknown.
      categories: () => window.api.categories.choices(),
    },
    filters: {
      defaults: { category_id: [], mandatory: 'all', regular: 'all', subscription: 'all' },
      query: ({ category_id, ...filters }) => ({ category_id: category_id.map(Number), ...filters }),
      render: (value, onChange, { choices }) => (
        <>
          <FilterGroup title="Categories" changed={value.category_id.length > 0}>
            <MultiSelect
              value={value.category_id}
              onChange={(category_id) => onChange({ ...value, category_id })}
              options={(choices.categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
              placeholder="All categories"
              allLabel="All categories"
            />
          </FilterGroup>
          <FilterGroup title="Mandatory" changed={value.mandatory !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.mandatory}
              onChange={(mandatory) => onChange({ ...value, mandatory })}
              options={yesNoAll}
            />
          </FilterGroup>
          <FilterGroup title="Regular" changed={value.regular !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.regular}
              onChange={(regular) => onChange({ ...value, regular })}
              options={yesNoAll}
            />
          </FilterGroup>
          <FilterGroup title="Subscription" changed={value.subscription !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.subscription}
              onChange={(subscription) => onChange({ ...value, subscription })}
              options={yesNoAll}
            />
          </FilterGroup>
        </>
      ),
    },
    own: {
      valuesOf: (row) => ({
        category_id: String(row.category_id),
        mandatory: row.mandatory,
        regular: row.regular,
        subscription: row.subscription,
      }),
      // An empty category is `null`, so the backend answers that it is required.
      toInput: (values) =>
        'category_id' in values ? { category_id: values.category_id ? Number(values.category_id) : null } : {},
    },
    fields: ({ date, amount, description }) => [
      date,
      ...amount,
      {
        id: 'category_id',
        label: 'Category',
        defaultValue: '',
        // A chosen category copies its flags into Mandatory and Regular; in Bulk Update only the category is set.
        render: ({ value, setValues, error, disabled }, { choices }) => (
          <Select
            label="Category"
            required
            placeholder="Select category..."
            emptyText="No categories"
            options={(choices.categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            value={value || undefined}
            onChange={(id) => {
              const chosen = choices.categories?.find((c) => String(c.id) === id);
              setValues({ category_id: id, ...(chosen && { mandatory: chosen.mandatory, regular: chosen.regular }) });
            }}
            error={error}
            disabled={disabled}
          />
        ),
      },
      {
        id: 'mandatory',
        row: 'flags',
        track: 'minmax(0, 1fr)',
        label: 'Mandatory',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Mandatory" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      {
        id: 'regular',
        row: 'flags',
        track: 'minmax(0, 1fr)',
        label: 'Regular',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Regular" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      {
        id: 'subscription',
        row: 'flags',
        track: 'minmax(0, 1fr)',
        label: 'Subscription',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Subscription" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      description,
    ],
    // Each field on its own: a category set here leaves the flags of the expenses as they are.
    bulk: [
      { field: 'date', value: '' },
      { field: 'original_currency', value: '' },
      { field: 'category_id' },
      { field: 'mandatory' },
      { field: 'regular' },
      { field: 'subscription' },
      { field: 'description' },
    ],
    import: {
      required: [],
      // A blank or missing Category gives Unknown; missing Subscription defaults to false.
      optional: ['category_id', 'description', 'mandatory', 'regular', 'subscription'],
      aliases: { subscription: ['Sub', 'Subs', 'Subscriptions'] },
      // A file names a category by its name.
      cells: {
        category_id: (id: string, choices) => choices.categories?.find((c) => String(c.id) === id)?.name ?? '',
      },
    },
  });

export type ExpensesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: ExpenseInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** The names and icons of the tables an expense moves to. */
const movedTables: Record<MovedTable, { name: string; icon: typeof FileText }> = {
  taxes: { name: 'Taxes', icon: FileText },
  commissions: { name: 'Commissions', icon: Scale },
};

/** A save the user did not confirm: the dialog stays open, without an error. */
const notConfirmed: Result<never> = { ok: false, issues: [] };

/**
 * The table expenses of a category are kept in instead of Expenses.
 * @param categoryId - the category of the form, as a Select value; empty or left out for none.
 * @returns the table, or null when the category keeps its expenses.
 */
async function movedTableOf(categoryId: string | undefined): Promise<MovedTable | null> {
  if (!categoryId) return null;
  const target = (await window.api.categories.choices()).find((c) => String(c.id) === categoryId)?.target;
  return target === 'taxes' || target === 'commissions' ? target : null;
}

/** The import result lines of the moved rows: "2 moved to Taxes, 1 moved to Commissions". */
function movedLines(result: ImportResult): string[] {
  const moved = (result as ImportResult & { moved?: MovedCounts }).moved;
  const parts = (Object.keys(movedTables) as MovedTable[])
    .filter((table) => (moved?.[table] ?? 0) > 0)
    .map((table) => `${moved?.[table]} moved to ${movedTables[table].name}`);
  return parts.length > 0 ? [parts.join(', ')] : [];
}

/** A move to confirm: the table, the number of expenses (none for the one of Add / Edit), and the answer. */
type MoveQuestion = { table: MovedTable; count: number | null; answer: (move: boolean) => void };

/** Data → Expenses (user-interface.md 5.1). */
export function ExpensesPage({ scope, onWrite, initialFilters, back }: ExpensesPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const [question, setQuestion] = useState<MoveQuestion | null>(null);
  const config = useMemo(() => {
    const base = expensesConfig();
    /** Asks whether to move the expenses; resolves with the answer. */
    const ask = (table: MovedTable, count: number | null) =>
      new Promise<boolean>((resolve) => setQuestion({ table, count, answer: resolve }));
    /** Saves after the user confirmed a move to another table, when the category asks for one. */
    const confirmed = async <T,>(
      categoryId: string | undefined,
      count: () => Promise<number | null>,
      write: () => Promise<Result<T>>,
    ): Promise<Result<T>> => {
      const table = await movedTableOf(categoryId);
      if (table && !(await ask(table, await count()))) return notConfirmed;
      return write();
    };
    /** The number of selected expenses: the ids, or every matching expense but the excluded ones. */
    const selectedCount = async (selection: Parameters<NonNullable<typeof base.batchUpdate>>[0]) => {
      if (Array.isArray(selection)) return selection.length;
      const { excludeIds = [], ...matching } = selection;
      const answer = await window.api.expenses.list({ ...matching, page: 1, size: 1 } as never);
      return answer.total - excludeIds.length;
    };
    const single = () => Promise.resolve(null);
    return {
      ...base,
      create: (values) => confirmed(values.category_id, single, () => base.create(values)),
      update: (id, values) => confirmed(values.category_id, single, () => base.update(id, values)),
      batchUpdate: (selection, patch) =>
        confirmed(
          patch.category_id,
          () => selectedCount(selection),
          () => base.batchUpdate?.(selection, patch) ?? Promise.resolve(notConfirmed),
        ),
      import: { ...base.import, resultDetails: movedLines },
    } satisfies typeof base;
  }, []);

  const answer = (move: boolean) => {
    question?.answer(move);
    setQuestion(null);
  };
  const moved = question && movedTables[question.table];
  return (
    <>
      <DataPage
        config={config}
        scope={scope}
        onWrite={onWrite}
        initialFilters={initialFilters ? filters : undefined}
        initialSort={sort}
        back={back}
      />
      {question && moved && (
        <AlertDialog
          tone="warning"
          icon={moved.icon}
          title={`Move to ${moved.name}?`}
          onClose={() => answer(false)}
          actions={
            <>
              <Button variant="secondary" onClick={() => answer(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => answer(true)}>
                Move
              </Button>
            </>
          }
        >
          <p>
            {question.count === null
              ? `This expense will be moved to ${moved.name} and removed from Expenses.`
              : `${countOf(question.count, 'expense')} will be moved to ${moved.name} and removed from Expenses.`}
          </p>
        </AlertDialog>
      )}
    </>
  );
}
