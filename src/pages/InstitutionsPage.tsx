import type { InstitutionDto } from '@services';
import { TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { labelCell } from './data/options';
import { KindIcon } from './KindIcon';
import { kindNames } from './institutions';

/** The kinds the user picks; Cash is built in. */
type Kind = Exclude<InstitutionDto['kind'], 'cash'>;

/** The filters of the page, as the backend's `list` takes them. */
type InstitutionFilter = { kind: Kind[] };

/** The values of the Add / Edit form, as the backend's `create` takes them. */
type InstitutionValues = { kind: Kind; name: string; code: string };

/** The choices of the Kind filter and field. */
const kindOptions: SelectOption<Kind>[] = [
  { value: 'bank', label: 'Bank' },
  { value: 'broker', label: 'Broker' },
];

const config: DataPageConfig<
  InstitutionDto,
  InstitutionFilter,
  InstitutionValues,
  ListPage<InstitutionDto>,
  InstitutionFilter
> = {
  title: 'Banks & Brokers',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.institutions.list(request),
  columns: [
    {
      id: 'kind',
      header: 'Kind',
      kind: 'text',
      sortable: true,
      render: (row) => <KindIcon kind={row.kind} />,
      detail: (row) => (
        <span className="inline-flex items-center gap-2">
          <KindIcon kind={row.kind} />
          {kindNames[row.kind]}
        </span>
      ),
    },
    // Long text keeps the width of 30 characters, the most a name shows before it is cut, so it does not jump.
    { id: 'name', header: 'Name', kind: 'longText', sortable: true },
    {
      id: 'code',
      header: 'Code',
      kind: 'text',
      sortable: true,
      // As the dialog names the code of a broker; a bank has none there, so none in its details.
      detailLabel: 'Ticker Symbol',
    },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  filters: {
    defaults: { kind: [] },
    render: (value, onChange) => (
      <FilterGroup title="Kind" changed={value.kind.length > 0}>
        <ToggleGroup
          type="multiple"
          value={value.kind}
          onChange={(kind) => onChange({ ...value, kind })}
          options={kindOptions}
        />
      </FilterGroup>
    ),
  },
  details: { relations: (id) => window.api.institutions.relations(id) },
  recordName: 'institution',
  rowName: (row) => row.name,
  fields: [
    {
      id: 'kind',
      label: 'Kind',
      defaultValue: 'bank',
      render: ({ value, onChange }) => (
        <ToggleGroup type="single" label="Kind" required value={value} onChange={onChange} options={kindOptions} />
      ),
    },
    {
      id: 'name',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter name" {...control} />,
    },
    {
      id: 'code',
      label: 'Ticker Symbol',
      defaultValue: '',
      // Only a broker has a code, and it needs one.
      render: ({ values, ...control }) =>
        values.kind === 'broker' && <TextInput label="Ticker Symbol" required placeholder="IBKR" {...control} />,
    },
  ],
  valuesOf: (row) => ({ kind: row.kind as Kind, name: row.name, code: row.code ?? '' }),
  create: (values) => window.api.institutions.create(values),
  update: (id, values) => window.api.institutions.update(id, values),
  // No bulk update: the Update button is not shown.
  batchDelete: (selection) => window.api.institutions.batchDelete(selection),
  fileName: 'institutions',
  export: (selection, columns) => window.api.institutions.export(selection, columns as (keyof InstitutionDto)[]),
  import: {
    required: ['name', 'kind'],
    optional: ['code'],
    // A kind set by hand reads as in the table.
    cells: { kind: labelCell(kindOptions) },
    // A file exported from the page names it Code, as the table does.
    aliases: { code: ['Code', 'Ticker Code', 'Ticker'] },
    run: (rows, columns) =>
      window.api.institutions.import(rows, { columns: columns as Record<string, keyof InstitutionValues> }),
  },
};

/** Accounts → Banks & Brokers (user-interface.md 5.11). */
export function InstitutionsPage() {
  return <DataPage config={config} />;
}
