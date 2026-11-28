import { useMemo } from 'react';
import { BanknoteArrowDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CommissionType } from '@db';
import type { InstitutionDto } from '@services';
import { Checkbox, MultiSelect, SearchMultiSelect, SearchSelect, Select, ToggleGroup } from '../components/base';
import type { SearchOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { enumOptions, labelCell, yesNoAll } from './data/options';
import { recordPage } from './data/records';
import { feeFor, forColumn, linkStatusFilter, linkedQuery } from './feeRecord';
import type { LinkStatus } from './feeRecord';
import { commissionTypeLabels as typeLabels } from './feeTypes';
import { KindIcon } from './KindIcon';
import { institutionOption, kindIcons } from './institutions';

/** The own filters of Commissions. */
type CommissionFilter = {
  institution_id: string[];
  type: CommissionType[];
  investment: 'all' | 'yes' | 'no';
  linked: LinkStatus;
};

/** The own Add / Edit values: the institution as a SearchSelect value, empty for none. */
type CommissionValues = { type: CommissionType; investment: boolean; institution_id: string };

/** The own lists of Commissions. */
type CommissionChoices = {
  /** Every bank, A→Z by name. */
  banks: InstitutionDto[];
  /** Every broker, A→Z by name. */
  brokers: InstitutionDto[];
  /** The ids of the institutions of the commissions, every year. */
  usedInstitutions: string[];
};

/**
 * The icon of each type, shown before its name in the table and in dropdowns: Banking and Broker have the icons of
 * the kinds of institutions; Unknown has none.
 */
const typeIcons: Partial<Record<CommissionType, LucideIcon>> = {
  atm: BanknoteArrowDown,
  banking: kindIcons.bank,
  broker: kindIcons.broker,
};

const typeOptions = enumOptions(typeLabels).map((option) => ({ ...option, icon: typeIcons[option.value] }));

/** The first option of the Institution field: no institution. */
const NO_INSTITUTION: SearchOption = { value: '', label: 'No institution' };

/**
 * The institutions a type of commission takes: banks for ATM and Banking, brokers for Broker, none for Unknown.
 * @param type - the type of the commission; empty while it is not known, which takes banks and brokers: in Bulk
 * Update while the selected commissions are of different types, and for a value set by hand in the import wizard.
 * @param choices - the loaded banks and brokers.
 */
function institutionsOf(type: CommissionType | '', choices: Partial<CommissionChoices>): InstitutionDto[] {
  if (type === '') return [...(choices.banks ?? []), ...(choices.brokers ?? [])];
  if (type === 'broker') return choices.brokers ?? [];
  return type === 'unknown' ? [] : (choices.banks ?? []);
}

/**
 * The institutions the commissions point at: A→Z by name.
 * @param choices - the loaded banks, brokers, and used ids.
 */
function usedInstitutions(choices: Partial<CommissionChoices>): InstitutionDto[] {
  const used = new Set(choices.usedInstitutions ?? []);
  return [...(choices.banks ?? []), ...(choices.brokers ?? [])]
    .filter((institution) => used.has(String(institution.id)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

/** The institution of a commission: the icon of its kind, then its name; empty when not set. */
function InstitutionCell({ name, kind }: { name?: string; kind?: InstitutionDto['kind'] }) {
  if (!name) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {kind && <KindIcon kind={kind} />}
      <span>{name}</span>
    </span>
  );
}

/** The description of the page (user-interface.md 5.10). */
const commissionsConfig = () =>
  recordPage<typeof window.api.commissions, CommissionFilter, CommissionValues, CommissionChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.commissions,
    title: 'Commissions',
    total: { label: 'Total Commissions' },
    // A commission that came back is a refund.
    refund: {
      name: 'Refund',
      plural: 'Refunds',
      past: 'Refunded',
      table: 'commissions',
      mirrored: ['type', 'investment', 'institution_id'],
    },
    recordName: 'commission',
    fileName: 'commissions',
    ...feeFor('commissions'),
    columns: ({ date, amount, currency, description }) => [
      date,
      amount,
      currency,
      // A grey badge with the icon of the type before its name; Unknown has none.
      {
        id: 'type',
        header: 'Type',
        kind: 'badge',
        sortable: true,
        value: (row) => typeLabels[row.type],
        icon: (row) => typeIcons[row.type],
        minWidth: 'min-w-24',
      },
      { id: 'investment', header: 'Investment', kind: 'flag', sortable: true },
      {
        id: 'institution',
        header: 'Institution',
        kind: 'text',
        sortable: true,
        sortBy: 'institution_id',
        value: (row) => row.institution_name ?? null,
        render: (row) => <InstitutionCell name={row.institution_name} kind={row.institution_kind} />,
        // No institution is the dash of an empty value in the details panel.
        detail: (row) =>
          row.institution_name ? <InstitutionCell name={row.institution_name} kind={row.institution_kind} /> : '',
      },
      forColumn(),
      description,
    ],
    choices: {
      banks: () => window.api.institutions.choices(['bank']),
      brokers: () => window.api.institutions.choices(['broker']),
      usedInstitutions: () => window.api.commissions.options('institution_id'),
    },
    filters: {
      defaults: { institution_id: [], type: [], investment: 'all', linked: 'all' },
      query: ({ institution_id, linked, ...rest }) => ({
        ...rest,
        institution_id: institution_id.map(Number),
        linked: linkedQuery(linked),
      }),
      render: (value, onChange, { choices }) => (
        <>
          <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
            <SearchMultiSelect
              aria-label="Institutions"
              value={value.institution_id}
              onChange={(institution_id) => onChange({ ...value, institution_id })}
              options={usedInstitutions(choices).map((institution) => institutionOption(institution))}
              placeholder="All institutions"
              allLabel="All institutions"
              searchPlaceholder="Search institution..."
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
          <FilterGroup title="Investment" changed={value.investment !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.investment}
              onChange={(investment) => onChange({ ...value, investment })}
              options={yesNoAll}
            />
          </FilterGroup>
          {linkStatusFilter(value.linked, (linked) => onChange({ ...value, linked }))}
        </>
      ),
    },
    own: {
      valuesOf: (row) => ({
        type: row.type,
        investment: row.investment,
        institution_id: row.institution_id === null ? '' : String(row.institution_id),
      }),
      // No institution is `null`.
      toInput: (values) => ({
        ...('type' in values && { type: values.type }),
        ...('institution_id' in values && {
          institution_id: values.institution_id ? Number(values.institution_id) : null,
        }),
      }),
    },
    fields: ({ date, amount, description }) => [
      date,
      ...amount,
      {
        id: 'type',
        label: 'Type',
        defaultValue: 'unknown',
        // A Broker commission is always an investment; an institution of another kind than the new type needs goes.
        render: ({ value, setValues, error, disabled, values }, { choices }) => (
          <Select
            label="Type"
            options={typeOptions}
            // Empty in Bulk Update while the selected commissions are of different types.
            value={value || undefined}
            placeholder="Select type..."
            onChange={(type) => {
              const kept = institutionsOf(type, choices).some((i) => String(i.id) === values.institution_id);
              setValues({ type, ...(type === 'broker' && { investment: true }), ...(!kept && { institution_id: '' }) });
            }}
            error={error}
            disabled={disabled}
          />
        ),
      },
      {
        id: 'investment',
        label: 'Investment',
        defaultValue: false,
        // A Broker commission is always an investment: checked whatever the value, which Bulk Update leaves as it was
        // when the type changes.
        render: ({ value, onChange, disabled, values }) => (
          <Checkbox
            label="Investment"
            checked={value || values.type === 'broker'}
            onChange={onChange}
            disabled={disabled || values.type === 'broker'}
          />
        ),
      },
      {
        id: 'institution_id',
        label: 'Institution',
        defaultValue: '',
        render: ({ value, onChange, error, disabled, values }, { choices }) => (
          <SearchSelect
            label="Institution"
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={[
              NO_INSTITUTION,
              // No type in the import wizard while Type has no value set by hand: banks and brokers.
              ...institutionsOf(values.type ?? '', choices).map((i) => institutionOption(i)),
            ]}
            searchPlaceholder="Search institution..."
          />
        ),
      },
      description,
    ],
    bulk: [
      { field: 'date', value: '' },
      { field: 'original_currency', value: '' },
      { field: 'type', value: '' },
      { field: 'investment' },
      { field: 'institution_id' },
      { field: 'description' },
    ],
    import: {
      required: [],
      optional: ['type', 'investment', 'institution_id', 'description'],
      // A file names an institution by its name; a Broker commission is an investment, as its checkbox shows.
      cells: {
        type: labelCell(typeOptions),
        investment: (investment: boolean, _choices, values) => (investment || values.type === 'broker' ? 'Yes' : 'No'),
        institution_id: (id: string, choices) =>
          [...(choices.banks ?? []), ...(choices.brokers ?? [])].find((i) => String(i.id) === id)?.name ?? '',
      },
    },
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
