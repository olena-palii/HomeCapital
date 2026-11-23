import { useMemo } from 'react';
import { Checkbox, ComboInput, MultiSelect, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { yesNoAll } from './data/options';
import { recordPage } from './data/records';

/** The own filters of Balances. */
type BalanceFilter = {
  name: string[];
  cash: 'all' | 'yes' | 'no';
};

/** The own Add / Edit values. */
type BalanceValues = {
  name: string;
  cash: boolean;
};

/** The own lists of Balances. */
type BalanceChoices = {
  /** The names of every balance A→Z. */
  names: string[];
};

/** The description of the page (user-interface.md 5.7). */
const balancesConfig = () =>
  recordPage<typeof window.api.balances, BalanceFilter, BalanceValues, BalanceChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.balances,
    title: 'Balances',
    // The total counts balances, not the matching records (user-interface.md 5.7).
    total: { label: 'Total Balances', noun: 'balance' },
    recordName: 'balance',
    fileName: 'balances',
    columns: ({ date, amount, currency, description }) => [
      date,
      { id: 'name', header: 'Name', kind: 'text', sortable: true },
      amount,
      currency,
      { id: 'cash', header: 'Cash', kind: 'flag', sortable: true },
      description,
    ],
    choices: {
      names: () => window.api.balances.options('name'),
    },
    filters: {
      defaults: { name: [], cash: 'all' },
      render: (value, onChange, { choices }) => (
        <>
          <FilterGroup title="Names" changed={value.name.length > 0}>
            <MultiSelect
              value={value.name}
              onChange={(name) => onChange({ ...value, name })}
              options={(choices.names ?? []).map((name) => ({ value: name, label: name }))}
              placeholder="All names"
              allLabel="All names"
            />
          </FilterGroup>
          <FilterGroup title="Cash" changed={value.cash !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.cash}
              onChange={(cash) => onChange({ ...value, cash })}
              options={yesNoAll}
            />
          </FilterGroup>
        </>
      ),
    },
    own: {
      valuesOf: (row) => ({ name: row.name, cash: row.cash }),
      toInput: () => ({}),
    },
    fields: ({ date, amount, description }) => [
      date,
      {
        id: 'name',
        label: 'Name',
        defaultValue: '',
        // Offers the names already stored, so a balance keeps its name and its latest value counts once.
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <ComboInput
            label="Name"
            required
            placeholder="Enter balance name..."
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            suggestions={choices.names ?? []}
          />
        ),
      },
      ...amount,
      {
        id: 'cash',
        label: 'Cash',
        defaultValue: false,
        render: ({ value, onChange, disabled }) => (
          <Checkbox label="Cash" checked={value} onChange={onChange} disabled={disabled} />
        ),
      },
      description,
    ],
    bulk: [
      { field: 'date' },
      { field: 'name' },
      { field: 'original_currency' },
      { field: 'cash' },
      { field: 'description' },
    ],
    import: {
      required: ['name'],
      optional: ['cash', 'description'],
    },
  });

export type BalancesPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Data → Balances (user-interface.md 5.7). */
export function BalancesPage({ scope, onWrite }: BalancesPageProps) {
  const config = useMemo(() => balancesConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
