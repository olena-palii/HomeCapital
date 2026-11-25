import { useMemo } from 'react';
import { MultiSelect, SearchSelect, Select, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { catalogOptions, enumOptions, labelCell } from './data/options';
import { recordPage } from './data/records';

/** The own filters of Taxes; MultiSelect and ToggleGroup take strings. */
type TaxFilter = {
  /** Which of the two the header year selects: the date the tax was paid, or the year it was paid for. */
  yearBy: 'date' | 'tax_year';
  country: string[];
  type: string[];
};

/** The own Add / Edit values: an empty country is no country, an empty year is no year. */
type TaxValues = {
  country: string;
  type: string;
  year: string;
};

/** The choices of the Year by filter. */
const yearByOptions: SelectOption<TaxFilter['yearBy']>[] = [
  { value: 'date', label: 'Date paid' },
  { value: 'tax_year', label: 'Tax year' },
];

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
  unknown: 'Unknown',
});

/** The color of each type, as a category has one; Unknown has none and shows grey. */
const typeColors: Record<string, string> = {
  tax: '#557dff',
  social: '#16a34a',
  medical: '#fe4342',
  military: '#b86021',
};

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
      {
        id: 'year',
        header: 'Year',
        kind: 'text',
        sortable: true,
        sortBy: 'tax_year',
        value: (row) => String(row.tax_year),
        // A year that is not set is the year of the date, shown muted.
        render: (row) => <span className={row.year === null ? 'text-text-faint' : undefined}>{row.tax_year}</span>,
      },
      amount,
      currency,
      { id: 'country', header: 'Country', kind: 'text', sortable: true },
      // A dot of the color of the type before its name, as a category has; Unknown has none.
      {
        id: 'type',
        header: 'Type',
        kind: 'badge',
        sortable: true,
        value: (row) => typeLabel(row.type),
        color: (row) => typeColors[row.type] ?? null,
      },
      description,
    ],
    choices: {
      countries: async () => (await window.api.countries.list({ size: ALL })).items,
      usedCountries: () => window.api.taxes.options('country'),
    },
    filters: {
      defaults: { yearBy: 'date', country: [], type: [] },
      // Without a year there is nothing to select by: All shows no Year by, and it goes back to Date paid.
      forYear: (_, year) => (year === 'all' ? { yearBy: 'date' } : {}),
      leading: (value, onChange, page) =>
        page.scope?.year !== 'all' && (
          <FilterGroup title="Year by" changed={value.yearBy !== 'date'}>
            <ToggleGroup
              type="single"
              value={value.yearBy}
              onChange={(yearBy) => onChange({ ...value, yearBy })}
              options={yearByOptions}
            />
          </FilterGroup>
        ),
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
            <FilterGroup title="Types" changed={value.type.length > 0}>
              <MultiSelect
                value={value.type}
                onChange={(type) => onChange({ ...value, type })}
                options={typeOptions}
                placeholder="All types"
                allLabel="All types"
              />
            </FilterGroup>
          </>
        );
      },
    },
    own: {
      valuesOf: (row) => ({
        country: row.country ?? '',
        type: row.type,
        year: row.year === null ? '' : String(row.year),
      }),
      // No country and no year are `null`.
      toInput: (values) => ({
        ...('country' in values ? { country: values.country || null } : {}),
        ...('year' in values ? { year: values.year ? Number(values.year) : null } : {}),
      }),
    },
    fields: ({ date, amount, description }) => [
      { ...date, row: 'date' },
      {
        id: 'year',
        row: 'date',
        label: 'Year',
        defaultValue: '',
        render: ({ value, onChange, error, disabled, values }) => (
          <TextInput
            label="Year"
            value={value}
            onChange={(text) => onChange(text.replace(/\D/g, '').slice(0, 4))}
            error={error}
            disabled={disabled}
            // No year is the year of the date.
            placeholder={values.date?.slice(0, 4) ?? ''}
          />
        ),
      },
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
        defaultValue: 'unknown',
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
      { field: 'year' },
      { field: 'original_currency', value: '' },
      { field: 'country', value: '' },
      { field: 'type', value: '' },
      { field: 'description' },
    ],
    import: {
      required: [],
      optional: ['year', 'country', 'type', 'description'],
      // A type set by hand reads as in the table.
      cells: { type: labelCell(typeOptions) },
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
