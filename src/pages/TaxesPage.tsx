import { useEffect, useMemo, useState } from 'react';
import { HeartPulse, Percent, Shield, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Checkbox, MultiSelect, SearchSelect, Select, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { catalogOptions, enumOptions, labelCell } from './data/options';
import { recordPage } from './data/records';
import { feeFor, forColumn, linkStatusFilter, linkedQuery } from './feeRecord';
import type { LinkStatus } from './feeRecord';
import { taxTypeLabels } from './feeTypes';
import {
  accountChoices,
  accountColumn,
  accountField,
  accountFilterDefaults,
  accountImport,
  accountInput,
  accountQuery,
  accountRequired,
  accountValuesOf,
  unknownAccountOption,
} from './recordAccount';
import type { RecordAccountChoices, RecordAccountFilter, RecordAccountValues } from './recordAccount';
import { AccountFilterGroups } from './accountFilters';
import { moneyTypeOptions } from './accounts';

/** The own filters of Taxes; MultiSelect and ToggleGroup take strings. */
type TaxFilter = RecordAccountFilter & {
  /** Which of the two the header year selects: the date the tax was paid, or the year it was paid for. */
  yearBy: 'date' | 'tax_year';
  country: string[];
  type: string[];
  linked: LinkStatus;
};

/** The own Add / Edit values: an empty country is no country, an empty year is no year. */
type TaxValues = RecordAccountValues & {
  country: string;
  type: string;
  year: string;
  withheld: boolean;
};

/** The choices of the Year by filter. */
const yearByOptions: SelectOption<TaxFilter['yearBy']>[] = [
  { value: 'date', label: 'Date paid' },
  { value: 'tax_year', label: 'Tax year' },
];

/** The own lists of Taxes. */
type TaxChoices = RecordAccountChoices & {
  /** Every country of the catalog, A→Z by code. */
  countries: { code: string; name: string }[];
  /** The countries of every tax, A→Z. */
  usedCountries: string[];
};

/** Page size that lists the whole catalog. */
const ALL = Number.MAX_SAFE_INTEGER;

/** The icon of each type, shown before its name in the table and in dropdowns; Unknown has none. */
const typeIcons: Record<string, LucideIcon> = {
  tax: Percent,
  social: Users,
  medical: HeartPulse,
  military: Shield,
};

/** The tax types, in the order of their values, each with its icon. */
const typeOptions = enumOptions(taxTypeLabels).map((option) => ({ ...option, icon: typeIcons[option.value] }));

/** The label of a stored type. */
const typeLabel = (type: string) => typeOptions.find((option) => option.value === type)?.label ?? type;

/**
 * A country as the details panel names it: its code, then its name from the catalog, "CZ Czechia"; the code alone
 * until the catalog arrives, and for a code it does not have.
 */
function CountryName({ code }: { code: string }) {
  // The name is kept with the code it is of, so the name of the country shown before is never written after this code.
  const [found, setFound] = useState<{ code: string; name: string | undefined }>();
  useEffect(() => {
    let current = true;
    void Promise.resolve()
      .then(() => window.api.countries.list({ size: ALL }))
      .then(
        (catalog) => current && setFound({ code, name: catalog.items.find((country) => country.code === code)?.name }),
      )
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [code]);
  const name = found?.code === code ? found.name : undefined;
  return <>{name ? `${code} ${name}` : code}</>;
}

/** The first option of the Country field: no country. */
const NO_COUNTRY = { value: '', label: 'No country' };

/** The description of the page (user-interface.md 5.9). */
const taxesConfig = () =>
  recordPage<typeof window.api.taxes, TaxFilter, TaxValues, TaxChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.taxes,
    title: 'Taxes',
    total: { label: 'Total Taxes' },
    // Tax that came back is a return.
    refund: {
      name: 'Return',
      plural: 'Returns',
      past: 'Returned',
      table: 'taxes',
      mirrored: ['type', 'country', 'year', 'withheld'],
    },
    recordName: 'tax',
    validate: accountRequired,
    fileName: 'taxes',
    // Only a withholding tax is linked to a record.
    ...feeFor('taxes', (row) => row.withheld),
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
      accountColumn(),
      amount,
      currency,
      // The table has room for the code; the details write the name after it.
      {
        id: 'country',
        header: 'Country',
        kind: 'text',
        sortable: true,
        detail: (row) => (row.country ? <CountryName code={row.country} /> : ''),
      },
      // A grey badge with the icon of the type before its name; Unknown has none.
      {
        id: 'type',
        header: 'Type',
        kind: 'badge',
        sortable: true,
        value: (row) => typeLabel(row.type),
        icon: (row) => typeIcons[row.type],
        minWidth: 'min-w-24',
      },
      // Whether the tax was withheld from a payment; the dialog and the details have room for its full name.
      { id: 'withheld', header: 'Withheld', detailLabel: 'Withholding Tax', kind: 'flag', sortable: true },
      forColumn(),
      description,
    ],
    choices: {
      countries: async () => (await window.api.countries.list({ size: ALL })).items,
      usedCountries: () => window.api.taxes.options('country'),
      ...accountChoices((column) => window.api.taxes.options(column)),
    },
    filters: {
      defaults: { ...accountFilterDefaults, yearBy: 'date', country: [], type: [], linked: 'all' },
      // Unlinked are the returns without the tax they give back and the withholding taxes without a record: a tax
      // that is neither takes no link, and the backend leaves it out.
      query: ({ linked, institution_id, account_type, account_id, ...rest }) => ({
        ...rest,
        ...accountQuery({ institution_id, account_type, account_id }),
        linked: linkedQuery(linked),
      }),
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
            <AccountFilterGroups
              value={value}
              onChange={onChange}
              choices={choices}
              types={moneyTypeOptions}
              unknown={unknownAccountOption}
            />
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
            {linkStatusFilter(value.linked, (linked) => onChange({ ...value, linked }))}
          </>
        );
      },
    },
    own: {
      valuesOf: (row) => ({
        country: row.country ?? '',
        type: row.type,
        year: row.year === null ? '' : String(row.year),
        withheld: row.withheld,
        ...accountValuesOf(row),
      }),
      // No country and no year are `null`.
      toInput: (values) => ({
        ...accountInput(values),
        ...('country' in values ? { country: values.country || null } : {}),
        ...('year' in values ? { year: values.year ? Number(values.year) : null } : {}),
      }),
    },
    fields: ({ date, amount, description }) => [
      accountField(),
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
      {
        id: 'withheld',
        label: 'Withholding Tax',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Withholding Tax" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'year' },
      { field: 'account_id' },
      { field: 'original_currency', value: '' },
      { field: 'country', value: '' },
      { field: 'type', value: '' },
      { field: 'withheld' },
      { field: 'description' },
    ],
    import: {
      required: [],
      optional: [...accountImport().optional, 'year', 'country', 'type', 'withheld', 'description'],
      labels: accountImport().labels,
      aliases: accountImport().aliases,
      controls: accountImport().controls,
      // A type set by hand reads as in the table.
      cells: { type: labelCell(typeOptions), withheld: (withheld: boolean) => (withheld ? 'Yes' : 'No') },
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
