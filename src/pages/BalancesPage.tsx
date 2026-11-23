import { useMemo } from 'react';
import { CreditCard } from 'lucide-react';
import type { BalanceDto, InstitutionDto } from '@services';
import { MultiSelect, SearchSelect, Select, TextInput } from '../components/base';
import type { SelectOption } from '../components/base';
import { FilterGroup } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { recordPage } from './data/records';
import { KindIcon } from './KindIcon';
import { institutionOption } from './institutions';

/** The own filters of Balances: institution ids as the MultiSelect holds them. */
type BalanceFilter = { institution_id: string[] };

/** The type of account a form shows; `none` for no type. */
type AccountTypeValue = NonNullable<BalanceDto['account_type']> | 'none';

/** The own Add / Edit values, as the form holds them. */
type BalanceValues = { institution_id: string; account_type: AccountTypeValue; last_four: string };

/** The own lists of Balances. */
type BalanceChoices = {
  /** Every institution: Cash first, then A→Z. */
  institutions: InstitutionDto[];
  /** The ids of the institutions of the balances, every year. */
  usedInstitutions: string[];
};

/** The choices of the Account Type field. */
const accountTypeOptions: SelectOption<AccountTypeValue>[] = [
  { value: 'none', label: 'None' },
  { value: 'account', label: 'Account' },
  { value: 'card', label: 'Card' },
];

/** The value of Cash, the institution a new balance opens with. */
const CASH = '0';

/** A listed balance as the Institution column reads it. */
type InstitutionCellRow = {
  institution: string | null;
  institution_name?: string;
  institution_kind?: InstitutionDto['kind'];
  account_type: BalanceDto['account_type'];
  last_four: string | null;
};

/** The institution of a balance: its kind icon and name, then the last four digits, a card with its icon. */
function InstitutionCell({ row }: { row: InstitutionCellRow }) {
  return (
    <span className="inline-flex items-center gap-2">
      {row.institution_kind && <KindIcon kind={row.institution_kind} />}
      <span>{row.institution_name ?? row.institution}</span>
      {row.last_four && (
        <span className="inline-flex items-center gap-1 text-text-muted">
          {row.account_type === 'card' && <CreditCard role="img" aria-label="Card" className="size-4 shrink-0" />}
          <span>•• {row.last_four}</span>
        </span>
      )}
    </span>
  );
}

/** The description of the page (user-interface.md 5.7). */
const balancesConfig = () =>
  recordPage<typeof window.api.balances, BalanceFilter, BalanceValues, BalanceChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api: () => window.api.balances,
    title: 'Balances',
    // The total counts accounts, not the matching records (user-interface.md 5.7).
    total: { label: 'Total Balances', noun: 'account' },
    recordName: 'balance',
    fileName: 'balances',
    columns: ({ date, amount, currency, description }) => [
      date,
      // The backend sorts balances by the name of the institution.
      {
        id: 'institution',
        header: 'Institution',
        kind: 'text',
        sortable: true,
        sortBy: 'institution_id',
        value: (row) => row.institution_name ?? row.institution,
        render: (row) => <InstitutionCell row={row} />,
      },
      amount,
      currency,
      description,
    ],
    choices: {
      institutions: () => window.api.institutions.choices(),
      usedInstitutions: () => window.api.balances.options('institution_id'),
    },
    filters: {
      defaults: { institution_id: [] },
      query: ({ institution_id }) => ({ institution_id: institution_id.map(Number) }),
      render: (value, onChange, { choices }) => {
        const used = new Set([CASH, ...(choices.usedInstitutions ?? [])]);
        return (
          <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
            <MultiSelect
              value={value.institution_id}
              onChange={(institution_id) => onChange({ ...value, institution_id })}
              options={(choices.institutions ?? [])
                .filter((i) => used.has(String(i.id)))
                .map((i) => institutionOption(i))}
              placeholder="All institutions"
              allLabel="All institutions"
            />
          </FilterGroup>
        );
      },
    },
    own: {
      valuesOf: (row) => ({
        institution_id: String(row.institution_id),
        account_type: row.account_type ?? 'none',
        last_four: row.last_four ?? '',
      }),
      // An empty institution is `null`, so the backend answers that it is required; None and no digits are none.
      toInput: (values) => ({
        ...('institution_id' in values && {
          institution_id: values.institution_id ? Number(values.institution_id) : null,
        }),
        ...('account_type' in values && {
          account_type: values.account_type === 'none' ? null : values.account_type,
        }),
        ...('last_four' in values && { last_four: values.last_four || null }),
      }),
    },
    fields: ({ date, amount, description }) => [
      date,
      {
        id: 'institution_id',
        label: 'Institution',
        defaultValue: CASH,
        render: ({ value, onChange, error, disabled }, { choices }) => (
          <SearchSelect
            label="Institution"
            required
            value={value || undefined}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={(choices.institutions ?? []).map((i) => institutionOption(i))}
            placeholder="Select institution..."
            searchPlaceholder="Search institution..."
          />
        ),
      },
      ...amount,
      {
        id: 'account_type',
        row: 'account',
        label: 'Account Type',
        defaultValue: 'none',
        render: ({ value, onChange, error, disabled }) => (
          <Select
            label="Account Type"
            value={value}
            onChange={onChange}
            error={error}
            disabled={disabled}
            options={accountTypeOptions}
          />
        ),
      },
      {
        id: 'last_four',
        row: 'account',
        label: 'Last Four Digits',
        defaultValue: '',
        render: (control) => <TextInput label="Last Four Digits" placeholder="1234" {...control} />,
      },
      description,
    ],
    bulk: [
      { field: 'date' },
      { field: 'institution_id', value: CASH },
      { field: 'original_currency' },
      { field: 'account_type' },
      { field: 'description' },
    ],
    import: {
      required: [],
      optional: ['institution_id', 'account_type', 'last_four', 'description'],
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
