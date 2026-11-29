import { useMemo } from 'react';
import type { Api } from '@ipc/contract';
import { AmountInput, DateField, SearchMultiSelect, SearchSelect, ToggleGroup } from '../components/base';
import type { FormFields } from '../components/data';
import { FilterGroup } from '../components/data';
import { formatDate, formatRate } from '../format/formatters';
import { currencyChoices } from './shared/currency-choices';
import { SyncRatesButton } from './shared/SyncButtons';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, DataScope } from './data/useDataPage';

/** An answer of `rates.list`. */
type RateListPage = Awaited<ReturnType<Api['rates']['list']>>;
/** A row of the Rates table: a stored rate. */
type RateRow = RateListPage['items'][number];

/** How the source of a rate is shown: `manual` is a rate the user entered. */
const sourceNames: Record<RateRow['origin'], string> = {
  manual: 'Entered',
  fetched: 'Fetched',
  imported: 'Imported',
  preloaded: 'Preloaded',
};

/** What `rates.list` takes: the backend's filter of the page, with the date range of the year. */
type RateQuery = Omit<NonNullable<Parameters<Api['rates']['list']>[0]>, 'page' | 'size' | 'sortBy' | 'sortOrder'>;

/** The panel's filters: the currencies on each side, and the sources. */
type RateFilter = { from_currency: string[]; to_currency: string[]; origin: RateRow['origin'][] };

/** Every rate of the year: no currency and no source chosen. */
const defaultFilters: RateFilter = { from_currency: [], to_currency: [], origin: [] };

/** Choices of the Source filter, in the order of the column's names. */
const sourceOptions = Object.entries(sourceNames).map(([value, label]) => ({
  value: value as RateRow['origin'],
  label,
}));

/** The rates of the panel's filters in the header's year; All has no date range. */
const query = (filters: RateFilter, scope: Omit<DataScope, 'converted'> | undefined): RateQuery => ({
  ...(scope && scope.year !== 'all' && { date_from: `${scope.year}-01-01`, date_to: `${scope.year}-12-31` }),
  ...filters,
});

/** The Add / Edit values. */
type RateValues = {
  date: string;
  from_currency: string;
  to_currency: string;
  rate: string;
};

/** The lists the filters and fields choose from. */
type RateChoices = {
  /** Every currency with a stored rate: the default ones first in default order, then A→Z. */
  rateCurrencies: string[];
  /** Every currency with its name, the default ones first in default order, then A→Z: the From and To fields. */
  currencies: { code: string; name: string }[];
};

type RateConfig = DataPageConfig<RateRow, RateFilter, RateValues, RateListPage, RateQuery, RateChoices>;

/**
 * The values as the backend takes them: the rate as a number. An empty rate is `null`, so the backend answers that it
 * is required; text that is not a number, such as a lone ".", goes as typed, so the backend names it and not NaN.
 */
function toInput(values: RateValues): Record<string, unknown> {
  const rate = Number(values.rate);
  return { ...values, rate: !values.rate ? null : Number.isNaN(rate) ? values.rate : rate };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Yesterday's local date as `YYYY-MM-DD`: the latest rate the online source has published. */
function yesterdayDate(): string {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** A field that picks any currency, searched by its code or name. */
function currencyField(id: 'from_currency' | 'to_currency', label: string, defaultValue: string) {
  return {
    id,
    row: 'pair',
    label,
    defaultValue,
    render: ({ value, onChange, error, disabled }, { choices }) => (
      <SearchSelect
        label={label}
        required
        value={value}
        onChange={onChange}
        error={error}
        disabled={disabled}
        options={(choices.currencies ?? []).map(({ code, name }) => ({ value: code, label: code, description: name }))}
        searchPlaceholder="Search currency..."
      />
    ),
  } satisfies FormFields<RateValues, RateChoices>[number];
}

/**
 * The description of the page; built when the page opens, so Yesterday is the day before the page was opened.
 * @param defaultCodes - default currency codes in default order: From and To of a new rate.
 */
function ratesConfig(defaultCodes: string[]): RateConfig {
  return {
    title: 'Rates',
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    list: (request) => window.api.rates.list(request),
    query,
    // Rates written in the background show at once: the page shows no converted amounts a notice would protect.
    reloadOn: (reload) => window.api.onDataChanged(reload),
    columns: [
      { id: 'date', header: 'Date', kind: 'date', sortable: true },
      { id: 'from_currency', header: 'From', kind: 'text', sortable: true },
      { id: 'to_currency', header: 'To', kind: 'text', sortable: true },
      { id: 'rate', header: 'Rate', kind: 'rate', sortable: true },
      { id: 'origin', header: 'Source', kind: 'text', sortable: true, value: (row) => sourceNames[row.origin] },
    ],
    defaultSort: { column: 'date', order: 'desc' },
    choices: { rateCurrencies: () => window.api.rates.currencies(), currencies: currencyChoices },
    filters: {
      defaults: defaultFilters,
      render: (value, onChange, { choices }) => {
        const codes = choices.rateCurrencies ?? [];
        const names = new Map((choices.currencies ?? []).map((c) => [c.code, c.name]));
        const options = codes.map((code) => ({ value: code, label: code, description: names.get(code) }));
        const currencyFilter = (key: 'from_currency' | 'to_currency', title: string) => (
          <FilterGroup title={title} changed={value[key].length > 0}>
            <SearchMultiSelect
              aria-label={title}
              value={value[key]}
              onChange={(codes) => onChange({ ...value, [key]: codes })}
              options={options}
              placeholder="All currencies"
              allLabel="All currencies"
              searchPlaceholder="Search currency..."
            />
          </FilterGroup>
        );
        return (
          <>
            {/* Nothing to choose before the first rate. */}
            {codes.length > 0 && currencyFilter('from_currency', 'From')}
            {codes.length > 0 && currencyFilter('to_currency', 'To')}
            <FilterGroup title="Source" changed={value.origin.length > 0}>
              <ToggleGroup
                type="multiple"
                value={value.origin}
                onChange={(origin) => onChange({ ...value, origin })}
                options={sourceOptions}
              />
            </FilterGroup>
          </>
        );
      },
    },
    recordName: 'rate',
    rowName: (row) => `${formatDate(row.date)} ${row.from_currency} → ${row.to_currency} ${formatRate(row.rate)}`,
    fields: [
      {
        id: 'date',
        label: 'Date',
        defaultValue: yesterdayDate(),
        render: (control) => <DateField label="Date" required {...control} />,
      },
      currencyField('from_currency', 'From', defaultCodes[0] ?? ''),
      currencyField('to_currency', 'To', defaultCodes[1] ?? ''),
      {
        id: 'rate',
        label: 'Rate',
        defaultValue: '',
        render: (control) => <AmountInput label="Rate" required placeholder="0.00" {...control} />,
      },
    ],
    // A write answers with the stored rate; the page reads only whether it worked.
    create: (values) => window.api.rates.create(toInput(values)),
    update: (id, values) => window.api.rates.update(id, toInput(values)),
    batchUpdate: (selection, patch) => window.api.rates.batchUpdate(selection, patch),
    batchDelete: (selection) => window.api.rates.batchDelete(selection),
    fileName: 'rates',
    export: (selection, columns) => window.api.rates.export(selection, columns as never),
    import: {
      required: ['date', 'from_currency', 'to_currency', 'rate'],
      optional: [],
      // A file from another app names the currencies of a pair base and quote.
      aliases: { from_currency: ['From Currency', 'Base'], to_currency: ['To Currency', 'Quote'] },
      run: (rows, columns) => window.api.rates.import(rows, { columns: columns }),
    },
  };
}

export type RatesPageProps = {
  /** The header's year and currency; only the year is read. */
  scope: DataScope;
  /** Default currency codes in default order when the page opened: From and To of a new rate. */
  defaultCodes: string[];
  /** Called after every write: rates decide which default currencies are enabled and the sync status. */
  onWrite: () => void;
  /** True while rates are being downloaded, from the header's selection: Sync rates turns. */
  syncing: boolean;
};

/** Data → Rates (user-interface.md 5.4). */
export function RatesPage({ scope, defaultCodes, onWrite, syncing }: RatesPageProps) {
  // The defaults of the page as it opened: a new default currency does not change a dialog being filled in.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const config = useMemo(() => ratesConfig(defaultCodes), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} actions={<SyncRatesButton running={syncing} />} />;
}
