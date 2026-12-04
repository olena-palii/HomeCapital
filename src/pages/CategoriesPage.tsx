import type { Api } from '@ipc/contract';
import type { CategoryDto } from '@services';
import { Checkbox, ColorField, IconField, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import { categoryIcon, categoryIconGroups } from './shared/category-icons';
import { CategoryIconCell } from './shared/CategoryIconCell';
import type { DataPageConfig, ListPage } from './data/useDataPage';

/** The filters of the Categories page, as the backend's `list` takes them. */
type CategoryFilter = Required<Pick<NonNullable<Parameters<Api['categories']['list']>[0]>, 'mandatory' | 'regular'>>;

/** Choices of the Mandatory and Regular filters. */
const yesNoAll: SelectOption<CategoryFilter['mandatory']>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

/** The values of the Add / Edit form, as the backend's `create` takes them. */
type CategoryValues = Pick<CategoryDto, 'color' | 'icon' | 'name' | 'mandatory' | 'regular'>;

/** The lists of the page: a color for the next new category, far from the colors of the others. */
type ColorChoices = { newColor: string };

const config: DataPageConfig<
  CategoryDto,
  CategoryFilter,
  CategoryValues,
  ListPage<CategoryDto>,
  CategoryFilter,
  ColorChoices
> = {
  title: 'Categories',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.categories.list(request),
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
    { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
    { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  // Loaded again after every write, so the next new category gets a color unlike the one just added.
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
      defaultValue: '#2563eb',
      // A new category starts with a color of its own; the dice asks for another one.
      initialValue: (choices) => choices.newColor ?? '#2563eb',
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
  import: {
    required: ['name'],
    optional: ['color', 'icon', 'mandatory', 'regular'],
    run: (rows, columns) => window.api.categories.import(rows, { columns: columns }),
  },
};

/** Data → Categories (user-interface.md 5.2). */
export function CategoriesPage() {
  return <DataPage config={config} />;
}
