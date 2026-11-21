import type { Api } from '@ipc/contract';
import type { CategoryDto } from '@services';
import { Checkbox, ColorField, Select, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataPageConfig } from './data/useDataPage';

/** The filters of the Categories page, as the backend's `list` takes them. */
type CategoryFilter = Required<
  Pick<NonNullable<Parameters<Api['categories']['list']>[0]>, 'mandatory' | 'regular' | 'type'>
>;

/** How a category type is shown. */
const typeLabels: Record<CategoryDto['type'], string> = {
  expenses: 'Expenses',
  taxes: 'Taxes',
  commissions: 'Commissions',
};

/** Choices of the Mandatory and Regular filters. */
const yesNoAll: SelectOption<CategoryFilter['mandatory']>[] = [
  { value: 'all', label: 'All' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

/** Choices of the Type filter, in the order of the types. */
const typeOptions = Object.entries(typeLabels).map(([value, label]) => ({
  value: value as CategoryDto['type'],
  label,
}));

/** The values of the Add / Edit form, as the backend's `create` takes them. */
type CategoryValues = Pick<CategoryDto, 'color' | 'name' | 'type' | 'mandatory' | 'regular'>;

const config: DataPageConfig<CategoryDto, CategoryFilter, CategoryValues> = {
  title: 'Categories',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.categories.list(request),
  columns: [
    { id: 'color', header: 'Color', kind: 'color' },
    // Long text keeps the width of 30 characters, the most a name shows before it is cut, so it does not jump.
    { id: 'name', header: 'Name', kind: 'longText', sortable: true },
    { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
    { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
    // The type as stored, as the export writes it.
    { id: 'type', header: 'Type', kind: 'badge', sortable: true },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  filters: {
    defaults: { mandatory: 'all', regular: 'all', type: [] },
    render: (value, onChange) => (
      <>
        <FilterGroup title="Mandatory">
          <ToggleGroup
            type="single"
            value={value.mandatory}
            onChange={(mandatory) => onChange({ ...value, mandatory })}
            options={yesNoAll}
          />
        </FilterGroup>
        <FilterGroup title="Regular">
          <ToggleGroup
            type="single"
            value={value.regular}
            onChange={(regular) => onChange({ ...value, regular })}
            options={yesNoAll}
          />
        </FilterGroup>
        <FilterGroup title="Type">
          <ToggleGroup
            type="multiple"
            value={value.type}
            onChange={(type) => onChange({ ...value, type })}
            options={typeOptions}
          />
        </FilterGroup>
      </>
    ),
  },
  recordName: 'category',
  rowName: (row) => row.name,
  fields: [
    {
      id: 'color',
      label: 'Color',
      defaultValue: '#2563eb',
      render: ({ value, onChange, disabled }) => (
        <ColorField label="Color" value={value} onChange={onChange} disabled={disabled} />
      ),
    },
    {
      id: 'name',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter category name" {...control} />,
    },
    {
      id: 'type',
      label: 'Type',
      defaultValue: 'expenses',
      render: (control) => <Select label="Type" options={typeOptions} {...control} />,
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
  bulk: [{ field: 'color' }, { field: 'type' }, { field: 'mandatory' }, { field: 'regular' }],
  batchUpdate: (selection, patch) => window.api.categories.batchUpdate(selection, patch),
  batchDelete: (selection) => window.api.categories.batchDelete(selection),
  fileName: 'categories',
  export: (selection, columns) => window.api.categories.export(selection, columns as (keyof CategoryDto)[]),
  import: {
    required: ['name'],
    optional: ['color', 'type', 'mandatory', 'regular'],
    run: (rows, columns) =>
      window.api.categories.import(rows, { columns: columns as Record<string, keyof CategoryValues> }),
  },
};

/** Data → Categories (user-interface.md 5.2). */
export function CategoriesPage() {
  return <DataPage config={config} />;
}
