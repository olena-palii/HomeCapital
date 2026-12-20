import type { InstitutionDto } from '@services';
import { TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { kindIcons, kindNames } from './accounts/institutions';

type Kind = Exclude<InstitutionDto['kind'], 'cash'>;

type InstitutionFilter = { kind: Kind[] };

type InstitutionValues = { kind: Kind; name: string; code: string };

const kindOptions: SelectOption<Kind>[] = [
  { value: 'bank', label: 'Bank' },
  { value: 'broker', label: 'Broker' },
  { value: 'exchange', label: 'Crypto Exchange' },
];

const config: DataPageConfig<
  InstitutionDto,
  InstitutionFilter,
  InstitutionValues,
  ListPage<InstitutionDto>,
  InstitutionFilter
> = {
  title: 'Banks & Brokers',
  list: (request) => window.api.institutions.list(request),
  columns: [
    {
      id: 'kind',
      header: 'Kind',
      kind: 'badge',
      sortable: true,
      value: (row) => kindNames[row.kind],
      icon: (row) => kindIcons[row.kind],
      minWidth: 'min-w-24',
    },
    { id: 'name', header: 'Name', kind: 'longText', sortable: true },
    {
      id: 'code',
      header: 'Code',
      kind: 'text',
      sortable: true,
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
      render: ({ values, ...control }) =>
        values.kind === 'broker' && <TextInput label="Ticker Symbol" required placeholder="IBKR" {...control} />,
    },
  ],
  valuesOf: (row) => ({ kind: row.kind as Kind, name: row.name, code: row.code ?? '' }),
  create: (values) => window.api.institutions.create(values),
  update: (id, values) => window.api.institutions.update(id, values),
  batchDelete: (selection) => window.api.institutions.batchDelete(selection),
  fileName: 'institutions',
  export: (selection, columns) => window.api.institutions.export(selection, columns as (keyof InstitutionDto)[]),
};

export function InstitutionsPage() {
  return <DataPage config={config} />;
}
