import type { Api } from '@ipc/contract';
import type { CategoryDto } from '@services';
import { Checkbox, ColorField, IconField, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import { categoryIcon, categoryIconGroups } from './shared/category-icons';
import { CategoryIconCell } from './shared/CategoryIconCell';
import type { DataPageConfig, ListPage } from './data/useDataPage';

type CategoryFilter = Required<Pick<NonNullable<Parameters<Api['categories']['list']>[0]>, 'mandatory' | 'regular'>>;

const yesNoAll: SelectOption<CategoryFilter['mandatory']>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

type CategoryValues = Pick<CategoryDto, 'color' | 'icon' | 'name' | 'mandatory' | 'regular'>;

type ColorChoices = { newColor: string };

const COLOR_UNTIL_A_NEW_ONE_LOADS = '#2563eb';

const config: DataPageConfig<
  CategoryDto,
  CategoryFilter,
  CategoryValues,
  ListPage<CategoryDto>,
  CategoryFilter,
  ColorChoices
> = {
  title: 'Categories',
  list: (request) => window.api.categories.list(request),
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
    { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
    { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  choices: { newColor: () => window.api.categories.randomColor() },
  filters: {
    defaults: { mandatory: 'all', regular: 'all' },
    render: (value, onChange) => (
      <>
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
      </>
    ),
  },
  details: { title: 'Category Details', relations: (id) => window.api.categories.relations(id) },
  recordName: 'category',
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
          onRandom={() => void window.api.categories.randomColor().then(onChange)}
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
      id: 'mandatory',
      label: 'Mandatory',
      defaultValue: false,
      render: ({ value, onChange, disabled }) => (
        <Checkbox label="Mandatory" checked={value} onChange={onChange} disabled={disabled} />
      ),
    },
    {
      id: 'regular',
      label: 'Regular',
      defaultValue: false,
      render: ({ value, onChange, disabled }) => (
        <Checkbox label="Regular" checked={value} onChange={onChange} disabled={disabled} />
      ),
    },
  ],
  create: (values) => window.api.categories.create(values),
  update: (id, values) => window.api.categories.update(id, values),
  bulk: [{ field: 'color' }, { field: 'icon' }, { field: 'mandatory' }, { field: 'regular' }],
  batchUpdate: (selection, patch) => window.api.categories.batchUpdate(selection, patch),
  batchValues: (selection) => window.api.categories.batchValues(selection),
  batchDelete: (selection) => window.api.categories.batchDelete(selection),
  fileName: 'categories',
  export: (selection, columns) => window.api.categories.export(selection, columns as (keyof CategoryDto)[]),
};

export function CategoriesPage() {
  return <DataPage config={config} />;
}
