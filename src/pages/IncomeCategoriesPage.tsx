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

type IncomeCategoryRow = Awaited<ReturnType<typeof window.api.incomeCategories.list>>['items'][number];

type IncomeCategoryValues = Pick<IncomeCategoryDto, 'color' | 'icon' | 'name' | 'passive'>;

type IncomeCategoryFilter = Required<Pick<NonNullable<Parameters<Api['incomeCategories']['list']>[0]>, 'passive'>>;

const percent = (rate: number) => `${formatNumber(rate, 3, 0)}%`;

type IncomeCategoryQuery = IncomeCategoryFilter & { year?: number };

type ColorChoices = { newColor: string };

const COLOR_UNTIL_A_NEW_ONE_LOADS = '#2563eb';

const config: DataPageConfig<
  IncomeCategoryRow,
  IncomeCategoryFilter,
  IncomeCategoryValues,
  ListPage<IncomeCategoryRow>,
  IncomeCategoryQuery,
  ColorChoices
> = {
  title: 'Income Categories',
  list: (request) => window.api.incomeCategories.list(request as never),
  query: (filters, scope) => (scope && scope.year !== 'all' ? { ...filters, year: scope.year } : filters),
  columns: [
    { id: 'color', header: 'Color', kind: 'color' },
    {
      id: 'icon',
      header: 'Icon',
      kind: 'text',
      render: (row) => <CategoryIconCell icon={row.icon} />,
    },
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
      value: (row) => (row.tax_rate === null ? null : percent(row.tax_rate)),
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
      defaultValue: COLOR_UNTIL_A_NEW_ONE_LOADS,
      initialValue: (choices) => choices.newColor ?? COLOR_UNTIL_A_NEW_ONE_LOADS,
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
    IncomeCategoryValues,
    ListPage<IncomeCategoryRow>,
    IncomeCategoryQuery,
    ColorChoices
  >['fields'],
  valuesOf: (row) => ({ color: row.color, icon: row.icon, name: row.name, passive: row.passive }),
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
};

export type IncomeCategoriesPageProps = {
  scope?: DataScope;
  onWrite?: () => void;
  back?: PageBack;
};

export function IncomeCategoriesPage({ scope, onWrite, back }: IncomeCategoriesPageProps) {
  return <DataPage config={config} scope={scope} onWrite={onWrite} back={back} />;
}
