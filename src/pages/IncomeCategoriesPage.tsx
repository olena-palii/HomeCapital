import type { Api } from '@ipc/contract';
import type { BatchDeleteResult, IncomeCategoryDto, Result } from '@services';
import { Checkbox, ColorField, IconField, TextInput, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { formatNumber } from '../format/formatters';
import { DataPage } from './data/DataPage';
import { yesNoAll } from './shared/options';
import { categoryIcon, categoryIconGroups } from './shared/category-icons';
import { CategoryIconCell } from './shared/CategoryIconCell';
import type { DataPageConfig, DataScope, ListPage } from './data/useDataPage';
import type { PageBack } from './shared/PageTitle';
import { IncomeCategoryTaxesDialog } from './IncomeCategoryTaxesDialog';

/** A row of the table: a category with its tax rate of the header's year. */
type IncomeCategoryRow = Awaited<ReturnType<typeof window.api.incomeCategories.list>>['items'][number];

/** The values of the Add / Edit form. The taxes of a category have a dialog of their own. */
type IncomeCategoryValues = Pick<IncomeCategoryDto, 'color' | 'icon' | 'name' | 'passive'>;

/** The filters of the page, as the backend's `list` takes them. */
type IncomeCategoryFilter = Required<Pick<NonNullable<Parameters<Api['incomeCategories']['list']>[0]>, 'passive'>>;

/** The fields of the import wizard: a file row may also bring the tax rate of a year. */
type IncomeCategoryImport = IncomeCategoryValues & { year: string; tax_rate: string };

/** A tax rate as entered, up to 3 decimals, like the Expected Taxes of an income. */
const percent = (rate: number) => `${formatNumber(rate, 3, 0)}%`;

/** What the list is asked for: the filters, and the year whose tax rates the rows carry; none for All years. */
type IncomeCategoryQuery = IncomeCategoryFilter & { year?: number };

/** The lists of the page: a color for the next new category, far from the colors of the others. */
type ColorChoices = { newColor: string };

const config: DataPageConfig<
  IncomeCategoryRow,
  IncomeCategoryFilter,
  IncomeCategoryImport,
  ListPage<IncomeCategoryRow>,
  IncomeCategoryQuery,
  ColorChoices
> = {
  title: 'Income Categories',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  // The table sorts by the name only, which the backend takes.
  list: (request) => window.api.incomeCategories.list(request as never),
  // The rate of the header's year; with All years, the latest rate.
  query: (filters, scope) => (scope && scope.year !== 'all' ? { ...filters, year: scope.year } : filters),
  columns: [
    { id: 'color', header: 'Color', kind: 'color' },
    {
      id: 'icon',
      header: 'Icon',
      kind: 'text',
      render: (row) => <CategoryIconCell icon={row.icon} />,
    },
    // The category as other tables show it. It keeps the width of a long text, so it does not jump.
    {
      id: 'name',
      header: 'Name',
      kind: 'badge',
      sortable: true,
      color: (row) => row.color,
      icon: (row) => categoryIcon(row.icon)?.icon,
      minWidth: 'min-w-52',
    },
    { id: 'passive', header: 'Passive', kind: 'flag', sortable: true },
    {
      id: 'tax_rate',
      header: 'Tax %',
      kind: 'text',
      // Of the header's year, or of the last year before it that has a rate.
      value: (row) => (row.tax_rate === null ? null : percent(row.tax_rate)),
      // A file has a row per year of a category.
      exportColumns: [
        { id: 'year', header: 'Year' },
        { id: 'tax_rate', header: 'Tax %' },
      ],
    },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  filters: {
    defaults: { passive: 'all' },
    render: (value, onChange) => (
      <FilterGroup title="Passive" changed={value.passive !== 'all'}>
        <ToggleGroup
          type="single"
          value={value.passive}
          onChange={(passive) => onChange({ ...value, passive })}
          options={yesNoAll}
        />
      </FilterGroup>
    ),
  },
  // Loaded again after every write, so the next new category gets a color unlike the one just added.
  choices: { newColor: () => window.api.incomeCategories.randomColor() },
  details: {
    title: 'Category Details',
    relations: (id) => window.api.incomeCategories.relations(id),
    section: {
      title: 'Taxes',
      emptyText: 'No taxes',
      load: async (row) =>
        (await window.api.incomeCategories.taxes(row.id)).map((tax) => ({
          label: String(tax.year),
          value: percent(tax.tax_rate),
        })),
      dialog: (row, onClose) => <IncomeCategoryTaxesDialog category={row} onClose={onClose} />,
    },
  },
  recordName: 'income category',
  rowName: (row) => row.name,
  fields: [
    {
      id: 'color',
      label: 'Color',
      defaultValue: '#2563eb',
      // A new category starts with a color of its own; the dice asks for another one.
      initialValue: (choices) => choices.newColor ?? '#2563eb',
      render: ({ value, onChange, disabled }) => (
        <ColorField
          label="Color"
          value={value}
          onChange={onChange}
          disabled={disabled}
          onRandom={() => void window.api.incomeCategories.randomColor().then(onChange)}
        />
      ),
    },
    {
      id: 'icon',
      label: 'Icon',
      defaultValue: 'tag',
      render: ({ value, onChange, disabled }) => (
        <IconField label="Icon" value={value} onChange={onChange} disabled={disabled} groups={categoryIconGroups} />
      ),
    },
    {
      id: 'name',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter category name" {...control} />,
    },
    {
      id: 'passive',
      label: 'Passive',
      defaultValue: false,
      render: ({ value, onChange, disabled }) => (
        <Checkbox label="Passive" checked={value} onChange={onChange} disabled={disabled} />
      ),
    },
  ] as DataPageConfig<
    IncomeCategoryRow,
    IncomeCategoryFilter,
    IncomeCategoryImport,
    ListPage<IncomeCategoryRow>,
    IncomeCategoryQuery,
    ColorChoices
  >['fields'],
  valuesOf: (row) =>
    ({ color: row.color, icon: row.icon, name: row.name, passive: row.passive }) as IncomeCategoryImport,
  // A write answers with the stored category; the page reads only whether it worked.
  create: ({ color, icon, name, passive }) =>
    window.api.incomeCategories.create({ color, icon, name, passive }) as Promise<Result<IncomeCategoryRow>>,
  update: (id, { color, icon, name, passive }) =>
    window.api.incomeCategories.update(id, { color, icon, name, passive }) as Promise<Result<IncomeCategoryRow>>,
  bulk: [{ field: 'color' }, { field: 'icon' }, { field: 'passive' }],
  batchUpdate: (selection, patch) => window.api.incomeCategories.batchUpdate(selection as never, patch),
  batchValues: (selection) => window.api.incomeCategories.batchValues(selection as never),
  batchDelete: (selection) =>
    window.api.incomeCategories.batchDelete(selection as never) as Promise<
      Result<BatchDeleteResult<IncomeCategoryRow>>
    >,
  fileName: 'income-categories',
  fileWithoutYear: true,
  export: (selection, columns) => window.api.incomeCategories.export(selection as never, columns as never),
  import: {
    required: ['name'],
    // A file names a category once per year that has a rate.
    optional: ['color', 'icon', 'passive', 'year', 'tax_rate'],
    labels: { year: 'Year', tax_rate: 'Tax %' },
    run: (rows, columns) => window.api.incomeCategories.import(rows, { columns: columns }),
  },
};

export type IncomeCategoriesPageProps = {
  /** The header's year and currency; only the year is read: the table shows the tax rates of that year. */
  scope?: DataScope;
  /** Called after a write so the shell can clear any return link. */
  onWrite?: () => void;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Data → Income Categories (user-interface.md 5.6). */
export function IncomeCategoriesPage({ scope, onWrite, back }: IncomeCategoriesPageProps) {
  return <DataPage config={config} scope={scope} onWrite={onWrite} back={back} />;
}
