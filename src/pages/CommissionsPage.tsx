import { useMemo } from 'react';
import type { CommissionType } from '@db';
import { Select, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { enumOptions } from './data/options';
import { recordPage } from './data/records';

/** The own filters of Commissions. */
type CommissionFilter = { type: CommissionType[] };

/** The own Add / Edit values. */
type CommissionValues = { type: CommissionType };

/** The labels of the types, in their order. */
const typeLabels: Record<CommissionType, string> = {
  atm: 'ATM',
  investment: 'Investment',
  banking: 'Banking',
  other: 'Other',
};

const typeOptions = enumOptions(typeLabels);

/** The description of the page (user-interface.md 5.10). */
const commissionsConfig = () =>
  recordPage<typeof window.api.commissions, CommissionFilter, CommissionValues, Record<string, never>>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.commissions,
    title: 'Commissions',
    total: { label: 'Total Commissions' },
    recordName: 'commission',
    fileName: 'commissions',
    columns: ({ date, amount, currency, description }) => [
      date,
      amount,
      currency,
      { id: 'type', header: 'Type', kind: 'text', sortable: true, value: (row) => typeLabels[row.type] },
      description,
    ],
    filters: {
      defaults: { type: [] },
      render: (value, onChange) => (
        <FilterGroup title="Type" changed={value.type.length > 0}>
          <ToggleGroup
            type="multiple"
            value={value.type}
            onChange={(type) => onChange({ ...value, type })}
            options={typeOptions}
          />
        </FilterGroup>
      ),
    },
    own: {
      valuesOf: (row) => ({ type: row.type }),
      toInput: (values) => ('type' in values ? { type: values.type } : {}),
    },
    fields: ({ date, amount, description }) => [
      date,
      ...amount,
      {
        id: 'type',
        label: 'Type',
        defaultValue: 'other',
        render: ({ value, onChange, error, disabled }) => (
          <Select
            label="Type"
            options={typeOptions}
            // Empty in Bulk Update while the selected commissions are of different types.
            value={value || undefined}
            placeholder="Select type..."
            onChange={(type) => onChange(type)}
            error={error}
            disabled={disabled}
          />
        ),
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'original_currency', value: '' },
      { field: 'type', value: '' },
      { field: 'description' },
    ],
    import: { required: [], optional: ['type', 'description'] },
  });

export type CommissionsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Data → Commissions (user-interface.md 5.10). */
export function CommissionsPage({ scope, onWrite }: CommissionsPageProps) {
  const config = useMemo(() => commissionsConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}
