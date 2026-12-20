import { useEffect, useMemo, useState } from 'react';
import { CircleDollarSign, HeartPulse, Percent, Shield, TrendingUp, Users, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Checkbox, MultiSelect, SearchSelect, Select, TextInput, ToggleGroup } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import { countOf } from '../format/formatters';
import type { DataScope } from './data/useDataPage';
import { catalogOptions, enumOptions } from './shared/options';
import { recordPage } from './data/records';
import { RecordTransaction } from './transactions/RecordTransaction';
import { splitAction, splitApi } from './transactions/split';
import type { LinkConfig } from './transactions/LinkedRecordDialog';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import { feeFor, forColumn, linkStatusFilter, linkedQuery } from './fees/feeRecord';
import type { LinkStatus } from './fees/feeRecord';
import { taxTypeLabels } from './fees/feeTypes';
import {
  accountChoices,
  accountColumn,
  accountField,
  accountFilterDefaults,
  accountInput,
  accountQuery,
  accountRequired,
  accountValuesOf,
  EXTERNAL_ACCOUNT,
  externalAccountOption,
  unknownAccountOption,
} from './accounts/recordAccount';
import type { RecordAccountChoices, RecordAccountFilter, RecordAccountValues } from './accounts/recordAccount';
import { AccountFilterGroups } from './accounts/accountFilters';

type TaxFilter = RecordAccountFilter & {
  yearBy: 'date' | 'tax_year';
  country: string[];
  type: string[];
  base: string[];
  linked: LinkStatus;
};

export type TaxInitialFilter = Partial<CommonFilter & TaxFilter> & {
  sort?: Sort;
};

type TaxValues = RecordAccountValues & {
  country: string;
  type: string;
  base: string;
  year: string;
  withheld: boolean;
  linked?: boolean;
};

const yearByOptions: SelectOption<TaxFilter['yearBy']>[] = [
  { value: 'date', label: 'Date paid' },
  { value: 'tax_year', label: 'Tax year' },
];

type TaxChoices = RecordAccountChoices & {
  countries: { code: string; name: string }[];
  usedCountries: string[];
};

const WHOLE_CATALOG = Number.MAX_SAFE_INTEGER;

const typeIcons: Record<string, LucideIcon> = {
  tax: Percent,
  social: Users,
  medical: HeartPulse,
  military: Shield,
};

const typeOptions = enumOptions(taxTypeLabels).map((option) => ({ ...option, icon: typeIcons[option.value] }));

const typeLabel = (type: string) => typeOptions.find((option) => option.value === type)?.label ?? type;

const baseIcons: Record<string, LucideIcon> = {
  incomes: Wallet,
  investments: TrendingUp,
  dividends: CircleDollarSign,
};

const baseOptions = enumOptions({
  incomes: 'Incomes',
  investments: 'Investments',
  dividends: 'Dividends',
  unknown: 'Unknown',
}).map((option) => ({ ...option, icon: baseIcons[option.value] }));

const baseLabel = (base: string) => baseOptions.find((option) => option.value === base)?.label ?? base;

function CountryName({ code }: { code: string }) {
  const [nameOfCode, setNameOfCode] = useState<{ code: string; name: string | undefined }>();
  useEffect(() => {
    let current = true;
    void Promise.resolve()
      .then(() => window.api.countries.list({ size: WHOLE_CATALOG }))
      .then(
        (catalog) =>
          current && setNameOfCode({ code, name: catalog.items.find((country) => country.code === code)?.name }),
      )
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [code]);
  const name = nameOfCode?.code === code ? nameOfCode.name : undefined;
  return <>{name ? `${code} ${name}` : code}</>;
}

function staysLinked(values: Partial<TaxValues>): boolean {
  return values.linked === true && (values.withheld !== false || values.account_id === EXTERNAL_ACCOUNT);
}

const NO_COUNTRY = { value: '', label: 'No country' };

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const taxesConfig = (api: () => typeof window.api.taxes = () => window.api.taxes) => ({
  ...recordPage<typeof window.api.taxes, TaxFilter, TaxValues, TaxChoices>({
    api,
    title: 'Taxes',
    total: { label: 'Total Taxes' },
    refund: {
      name: 'Return',
      plural: 'Returns',
      past: 'Returned',
      table: 'taxes',
      mirrored: ['type', 'base', 'country', 'year', 'withheld'],
    },
    detailsAction: splitAction(
      'Split Tax',
      (id): LinkConfig => taxesConfig(splitApi(window.api.taxes, 'taxes', id)) as unknown as LinkConfig,
    ),
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="taxes" id={row.id} version={page.answer} />,
    recordName: 'tax',
    validate: accountRequired,
    fileName: 'taxes',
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
        render: (row) => <span className={row.year === null ? 'text-text-faint' : undefined}>{row.tax_year}</span>,
      },
      accountColumn(true, true),
      amount,
      currency,
      {
        id: 'country',
        header: 'Country',
        kind: 'text',
        sortable: true,
        detail: (row) => (row.country ? <CountryName code={row.country} /> : ''),
      },
      {
        id: 'type',
        header: 'Type',
        kind: 'badge',
        sortable: true,
        value: (row) => typeLabel(row.type),
        icon: (row) => typeIcons[row.type],
        minWidth: 'min-w-24',
      },
      { id: 'base', header: 'Base', kind: 'text', sortable: true, value: (row) => baseLabel(row.base) },
      { id: 'withheld', header: 'Withheld', detailLabel: 'Withholding Tax', kind: 'flag', sortable: true },
      forColumn(),
      description,
    ],
    choices: {
      countries: async () => (await window.api.countries.list({ size: WHOLE_CATALOG })).items,
      usedCountries: () => window.api.taxes.options('country'),
      ...accountChoices((column) => window.api.taxes.options(column)),
    },
    filters: {
      defaults: { ...accountFilterDefaults, yearBy: 'date', country: [], type: [], base: [], linked: 'all' },
      query: ({ linked, institution_id, account_id, ...rest }) => ({
        ...rest,
        ...accountQuery({ institution_id, account_id }),
        linked: linkedQuery(linked),
      }),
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
              unknown={unknownAccountOption}
              external={externalAccountOption}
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
            <FilterGroup title="Bases" changed={value.base.length > 0}>
              <MultiSelect
                value={value.base}
                onChange={(base) => onChange({ ...value, base })}
                options={baseOptions}
                placeholder="All bases"
                allLabel="All bases"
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
        base: row.base,
        year: row.year === null ? '' : String(row.year),
        withheld: row.withheld,
        linked: [row.income_id, row.dividend_id, row.investment_id, row.crypto_investment_id].some((id) => id != null),
        ...accountValuesOf(row),
      }),
      toInput: (values) => ({
        ...accountInput(values, true),
        ...('country' in values ? { country: values.country || null } : {}),
        ...('year' in values ? { year: values.year ? Number(values.year) : null } : {}),
        linked: undefined,
      }),
    },
    fields: ({ date, amount, description }) => [
      accountField({
        external: true,
        onPick: (_, __, picked) => (picked === EXTERNAL_ACCOUNT ? { withheld: true } : {}),
      }),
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
        row: 'type',
        label: 'Type',
        defaultValue: 'unknown',
        render: ({ value, onChange, error, disabled }) => (
          <Select
            label="Type"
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
        id: 'base',
        row: 'type',
        label: 'Base',
        defaultValue: 'unknown',
        render: ({ value, onChange, error, disabled, values }) => (
          <Select
            label="Base"
            value={value || undefined}
            placeholder="Select base..."
            onChange={onChange}
            error={error}
            disabled={disabled || staysLinked(values)}
            options={baseOptions}
          />
        ),
      },
      {
        id: 'withheld',
        label: 'Withholding Tax',
        defaultValue: false,
        render: ({ value, onChange, disabled, values }) => {
          const external = values.account_id === EXTERNAL_ACCOUNT;
          return (
            <Checkbox
              label="Withholding Tax"
              checked={value || external}
              onChange={onChange}
              disabled={disabled || external}
            />
          );
        },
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
      { field: 'base', value: '' },
      { field: 'withheld' },
      { field: 'description' },
    ],
  }),
  bulkFromRecord: (count: number) =>
    `${countOf(count, 'tax')} ${count === 1 ? 'takes its' : 'take their'} base from a linked record.`,
});

export type TaxesPageProps = {
  scope: DataScope;
  onWrite: () => void;
  initialFilters?: TaxInitialFilter;
  back?: PageBack;
};

export function TaxesPage({ scope, onWrite, initialFilters, back }: TaxesPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => taxesConfig(), []);
  return (
    <DataPage
      config={config}
      scope={scope}
      onWrite={onWrite}
      initialFilters={initialFilters ? filters : undefined}
      initialSort={sort}
      back={back}
    />
  );
}
