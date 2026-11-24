import { useMemo } from 'react';
import { MultiSelect, SearchSelect, Select, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { catalogOptions, enumOptions } from './data/options';
import { recordPage } from './data/records';

/** The own filters of Taxes; MultiSelect and ToggleGroup take strings. */
type TaxFilter = {
  country: string[];
  type: string[];
};

/** The own Add / Edit values: an empty country is no country. */
type TaxValues = {
  country: string;
  type: string;
};

/** The own lists of Taxes. */
type TaxChoices = {
  /** Every country of the catalog, A→Z by code. */
  countries: { code: string; name: string }[];
  /** The countries of every tax, A→Z. */
  usedCountries: string[];
};

/** Page size that lists the whole catalog. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The labels of the tax types, in the order of their values. */
const typeOptions = enumOptions({
  tax: 'Tax',
  social: 'Social',
  medical: 'Medical',
  military: 'Military',
  other: 'Other',
});

/** The label of a stored type. */
const typeLabel = (type: string) => typeOptions.find((option) => option.value === type)?.label ?? type;

/** The first option of the Country field: no country. */
const NO_COUNTRY = { value: '', label: 'No country' };

/** The description of the page (user-interface.md 5.9). */
const taxesConfig = () =>
  recordPage<typeof window.api.taxes, TaxFilter, TaxValues, TaxChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.taxes,
    title: 'Taxes',
    total: { label: 'Total Taxes' },
    recordName: 'tax',
    fileName: 'taxes',
    columns: ({ date, amount, currency, description }) => [
      date,
      amount,
      currency,
      { id: 'country', header: 'Country', kind: 'text', sortable: true },
      { id: 'type', header: 'Type', kind: 'text', sortable: true, value: (row) => typeLabel(row.type) },
      description,
    ],
    choices: {
      countries: async () => (await window.api.countries.list({ size: ALL })).items,
      usedCountries: () => window.api.taxes.options('country'),
    },
    filters: {
      defaults: { country: [], type: [] },
      render: (value, onChange, { choices }) => {
        const names = new Map((choices.countries ?? []).map((c) => [c.code, c.name]));
        return (
          <>
            <FilterGroup title="Countries" changed={value.country.length > 0}>
              <MultiSelect
                value={value.country}
                onChange={(country) => onChange({ ...value, country })}
                options={(choices.usedCountries ?? []).map((code) => ({
                  value: code,
                  label: `${code} ${names.get(code) ?? ''}`.trim(),
                }))}
                placeholder="All countries"
                allLabel="All countries"
              />
            </FilterGroup>
            <FilterGroup title="Type" changed={value.type.length > 0}>
              <ToggleGroup
                type="multiple"
                value={value.type}
                onChange={(type) => onChange({ ...value, type })}
                options={typeOptions}
              />
            </FilterGroup>
          </>
        );
      },
    },
    own: {
      valuesOf: (row) => ({ country: row.country ?? '', type: row.type }),
      // No country is `null`.
      toInput: (values) => ('country' in values ? { country: values.country || null } : {}),
    },
    fields: ({ date, amount, description }) => [
      date,
      ...amount,
      {
        id: 'country',
        label: 'Country',
        defaultValue: '',
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <SearchSelect
            label="Country"
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={[NO_COUNTRY, ...catalogOptions(choices.countries ?? [], choices.usedCountries ?? [])]}
            searchPlaceholder="Search country..."
          />
        ),
      },
      {
        id: 'type',
        label: 'Type',
        defaultValue: 'other',
        render: ({ value, onChange, error, disabled }) => (
          <Select
            label="Type"
            // Empty in Bulk Update while the selected taxes are of different types.
            value={value || undefined}
            placeholder="Select type..."
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={typeOptions}
          />
        ),
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'original_currency', value: '' },
      { field: 'country', value: '' },
      { field: 'type', value: '' },
      { field: 'description' },
    ],
    import: {
      required: [],
      optional: ['country', 'type', 'description'],
    },
  });

export type TaxesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Data → Taxes (user-interface.md 5.9). */
export function TaxesPage({ scope, onWrite }: TaxesPageProps) {
  const config = useMemo(() => taxesConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
