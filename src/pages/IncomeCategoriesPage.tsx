import type { IncomeCategoryDto } from '@services';
import { ColorField, TextInput } from '../components/base';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';

/** The values of the Add / Edit form, as the backend's `create` takes them. */
type IncomeCategoryValues = Pick<IncomeCategoryDto, 'color' | 'name'>;

/** The lists of the page: a color for the next new category, far from the colors of the others. */
type ColorChoices = { newColor: string };

const config: DataPageConfig<
  IncomeCategoryDto,
  Record<string, never>,
  IncomeCategoryValues,
  ListPage<IncomeCategoryDto>,
  Record<string, never>,
  ColorChoices
> = {
  title: 'Income Categories',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.incomeCategories.list(request),
  columns: [
    { id: 'color', header: 'Color', kind: 'color' },
    // Long text keeps the width of 30 characters, the most a name shows before it is cut, so it does not jump.
    { id: 'name', header: 'Name', kind: 'longText', sortable: true },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  // Loaded again after every write, so the next new category gets a color unlike the one just added.
  choices: { newColor: () => window.api.incomeCategories.randomColor() },
  details: { title: 'Category Details', relations: (id) => window.api.incomeCategories.relations(id) },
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
      id: 'name',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter category name" {...control} />,
    },
  ],
  create: (values) => window.api.incomeCategories.create(values),
  update: (id, values) => window.api.incomeCategories.update(id, values),
  bulk: [{ field: 'color' }],
  batchUpdate: (selection, patch) => window.api.incomeCategories.batchUpdate(selection, patch),
  batchValues: (selection) => window.api.incomeCategories.batchValues(selection),
  batchDelete: (selection) => window.api.incomeCategories.batchDelete(selection),
  fileName: 'income-categories',
  export: (selection, columns) => window.api.incomeCategories.export(selection, columns as (keyof IncomeCategoryDto)[]),
  import: {
    required: ['name'],
    optional: ['color'],
    run: (rows, columns) =>
      window.api.incomeCategories.import(rows, { columns: columns as Record<string, keyof IncomeCategoryValues> }),
  },
};

/** Data → Income Categories (user-interface.md 5.6). */
export function IncomeCategoriesPage() {
  return <DataPage config={config} />;
}
