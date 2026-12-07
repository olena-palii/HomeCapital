import { useMemo } from 'react';
import { BanknoteArrowDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { InstitutionDto } from '@services';
import { Checkbox, MultiSelect, SearchMultiSelect, SearchSelect, Select, ToggleGroup } from '../components/base';
import type { SearchOption } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { enumOptions, labelCell, yesNoAll } from './shared/options';
import { recordPage } from './data/records';
import { RecordTransaction } from './transactions/RecordTransaction';
import type { CommonFilter } from './data/records';
import type { PageBack } from './shared/PageTitle';
import { feeFor, forColumn, linkStatusFilter, linkedQuery } from './fees/feeRecord';
import type { LinkStatus } from './fees/feeRecord';
import { commissionTypeLabels as typeLabels } from './fees/feeTypes';
import type { CommissionType } from './fees/feeTypes';
import { KindIcon } from './accounts/KindIcon';
import { institutionOption, kindIcons } from './accounts/institutions';
import {
  accountChoices,
  accountColumn,
  accountField,
  accountImport,
  accountInput,
  accountQuery,
  accountRequired,
  accountValuesOf,
  EXTERNAL_ACCOUNT,
  externalAccountOption,
  UNKNOWN_ACCOUNT,
  unknownAccountOption,
} from './accounts/recordAccount';
import type { RecordAccountChoices, RecordAccountFilter, RecordAccountValues } from './accounts/recordAccount';
import { AccountFilterGroups } from './accounts/accountFilters';
import { keptAccounts } from './accounts/offeredAccounts';

/** The own filters of Commissions. */
type CommissionFilter = RecordAccountFilter & {
  type: CommissionType[];
  investment: 'all' | 'yes' | 'no';
  withheld: 'all' | 'yes' | 'no';
  linked: LinkStatus;
};

/** Filters and optional sort that can be pre-applied when opening Commissions (for example from a report drill-down). */
export type CommissionInitialFilter = Partial<CommonFilter & CommissionFilter> & {
  sort?: Sort;
};

/**
 * The own Add / Edit values. The institution of a commission is the one of its account; the form has no field of
 * it, and only the import wizard sets it by hand.
 */
type CommissionValues = RecordAccountValues & {
  type: CommissionType;
  investment: boolean;
  withheld: boolean;
  institution_id?: string;
  /** Whether the commission is linked to a dividend or to an investment; its link is set in the details, not here. */
  linked?: boolean;
};

/** The own lists of Commissions. */
type CommissionChoices = RecordAccountChoices & {
  /** Every institution: a commission with an account has the institution of it, of any kind. */
  institutions: InstitutionDto[];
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

/** The first option of the Institution of the import wizard: no institution. */
const NO_INSTITUTION: SearchOption = { value: '', label: 'No institution' };

/** The parts of an import file that name the account of a commission, and whether it is External. */
const fileAccount = accountImport(false, true);

/**
 * Whether a commission on this account may be a Broker commission: the account is one of a broker, or the commission
 * has no account, which takes every type.
 * @param accountId - the value of the Account field.
 * @param choices - the loaded accounts.
 */
function takesBroker(accountId: string | undefined, choices: Partial<CommissionChoices>): boolean {
  if (!accountId || accountId === UNKNOWN_ACCOUNT) return true;
  const account = (choices.accounts ?? []).find((one) => String(one.id) === accountId);
  return !account || account.institution_kind === 'broker';
}

/**
 * The institutions the commissions point at: A→Z by name.
 * @param choices - the loaded institutions and used ids.
 */
function usedInstitutions(choices: Partial<CommissionChoices>): InstitutionDto[] {
  const used = new Set(choices.usedInstitutions ?? []);
  return (choices.institutions ?? [])
    .filter((institution) => used.has(String(institution.id)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

/**
 * Whether a commission of the form stays linked to a dividend or to an investment when saved: one that stops being a
 * withholding commission is unlinked, unless it is External.
 * @param values - the values of the form.
 */
function staysLinked(values: Partial<CommissionValues>): boolean {
  return values.linked === true && (values.withheld !== false || values.account_id === EXTERNAL_ACCOUNT);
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
// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const commissionsConfig = (api: () => typeof window.api.commissions = () => window.api.commissions) =>
  recordPage<typeof window.api.commissions, CommissionFilter, CommissionValues, CommissionChoices>({
    // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
    api,
    title: 'Commissions',
    total: { label: 'Total Commissions' },
    // A commission that came back is a refund.
    refund: {
      name: 'Refund',
      plural: 'Refunds',
      past: 'Refunded',
      table: 'commissions',
      mirrored: ['type', 'investment', 'withheld'],
    },
    // The transaction the record was made of, with Open transaction.
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="commissions" id={row.id} version={page.answer} />,
    recordName: 'commission',
    validate: accountRequired,
    fileName: 'commissions',
    // Only a withholding commission is linked to a record.
    ...feeFor('commissions', (row) => row.withheld),
    // The institution is no field of the dialog: the details keep it after Investment, before the description.
    detailsOrder: [
      'account',
      'date',
      'amount',
      'currency',
      'type',
      'investment',
      'withheld',
      'institution',
      'for',
      'description',
    ],
    columns: ({ date, amount, currency, description }) => [
      date,
      // A file names the institution of a commission by a column of its own.
      accountColumn(false, true),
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
      // Whether the commission was charged on a record; the details have room for its full name.
      { id: 'withheld', header: 'Withheld', detailLabel: 'Withholding Commission', kind: 'flag', sortable: true },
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
      institutions: () => window.api.institutions.choices(),
      usedInstitutions: () => window.api.commissions.options('institution_id'),
      ...accountChoices((column) => window.api.commissions.options(column)),
    },
    filters: {
      defaults: {
        institution_id: [],
        account_type: [],
        account_id: [],
        type: [],
        investment: 'all',
        withheld: 'all',
        linked: 'all',
      },
      // The institution of a commission is its own filter: with an account it is the institution of the account.
      query: ({ institution_id, account_type, account_id, linked, ...rest }) => ({
        ...rest,
        institution_id: institution_id.map(Number),
        ...accountQuery({ institution_id, account_type, account_id }, false),
        linked: linkedQuery(linked),
      }),
      render: (value, onChange, { choices }) => (
        <>
          <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
            <SearchMultiSelect
              aria-label="Institutions"
              value={value.institution_id}
              // The chosen accounts of other institutions are not offered any more: they are dropped.
              onChange={(institution_id) =>
                onChange({
                  ...value,
                  institution_id,
                  account_id: keptAccounts(
                    choices,
                    { institution_id, account_type: value.account_type },
                    value.account_id,
                    unknownAccountOption,
                    externalAccountOption,
                  ),
                })
              }
              options={usedInstitutions(choices).map((institution) => institutionOption(institution))}
              placeholder="All institutions"
              allLabel="All institutions"
              searchPlaceholder="Search institution..."
            />
          </FilterGroup>
          <AccountFilterGroups
            value={value}
            onChange={onChange}
            choices={choices}
            institutions={false}
            unknown={unknownAccountOption}
            external={externalAccountOption}
          />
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
          <FilterGroup title="Withheld" changed={value.withheld !== 'all'}>
            <ToggleGroup
              type="single"
              value={value.withheld}
              onChange={(withheld) => onChange({ ...value, withheld })}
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
        withheld: row.withheld,
        linked: row.dividend_id != null || row.investment_id != null,
        ...accountValuesOf(row),
      }),
      // No institution is `null`.
      toInput: (values) => ({
        ...('type' in values && { type: values.type }),
        ...accountInput(values, true),
        ...('institution_id' in values && {
          institution_id: values.institution_id ? Number(values.institution_id) : null,
        }),
        // The link is set in the details panel: the dialog does not send it.
        linked: undefined,
      }),
    },
    fields: ({ date, amount, description }) => [
      // A Broker commission takes an account of a broker only: on any other account it becomes Unknown. A linked
      // refund keeps the type of its commission, and the save says that it takes no such account. An External
      // commission is always a withholding commission.
      accountField({
        external: true,
        onPick: (account, { values, mode }, picked) => {
          if (picked === EXTERNAL_ACCOUNT) return { withheld: true };
          const { refund, refund_of_id: original } = values as { refund?: boolean; refund_of_id?: number | null };
          const follows = mode === 'edit' && original != null && Boolean(refund);
          return values.type === 'broker' && account && account.institution_kind !== 'broker' && !follows
            ? { type: 'unknown', ...(!staysLinked(values) && { investment: false }) }
            : {};
        },
      }),
      date,
      ...amount,
      {
        id: 'type',
        label: 'Type',
        defaultValue: 'unknown',
        // Broker is offered for an account of a broker and for no account. A Broker commission is always an
        // investment; any other type starts as none, unless the commission stays linked to a dividend or an investment.
        render: ({ value, setValues, error, disabled, values }, { choices }) => (
          <Select
            label="Type"
            options={typeOptions.filter(
              (option) => option.value !== 'broker' || value === 'broker' || takesBroker(values.account_id, choices),
            )}
            // Empty in Bulk Update while the selected commissions are of different types.
            value={value || undefined}
            placeholder="Select type..."
            onChange={(type) =>
              setValues({
                type,
                ...(type === 'broker' && { investment: true }),
                ...(type !== 'broker' && value === 'broker' && !staysLinked(values) && { investment: false }),
              })
            }
            error={error}
            disabled={disabled}
          />
        ),
      },
      {
        id: 'investment',
        label: 'Investment',
        defaultValue: false,
        // A Broker commission, and one that stays linked to a dividend or to an investment, is always an investment:
        // checked whatever the value, which Bulk Update leaves as it was when the type changes.
        render: ({ value, onChange, disabled, values }) => {
          const always = values.type === 'broker' || staysLinked(values);
          return (
            <Checkbox label="Investment" checked={value || always} onChange={onChange} disabled={disabled || always} />
          );
        },
      },
      {
        id: 'withheld',
        label: 'Withholding Commission',
        // Most commissions are charged on a record; a fee for holding the account is not. Checked and disabled while
        // the account is External: such a commission was withheld.
        defaultValue: true,
        render: ({ value, onChange, disabled, values }) => {
          const external = values.account_id === EXTERNAL_ACCOUNT;
          return (
            <Checkbox
              label="Withholding Commission"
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
      { field: 'account_id' },
      { field: 'original_currency', value: '' },
      { field: 'type', value: '' },
      { field: 'investment' },
      { field: 'withheld' },
      { field: 'description' },
    ],
    import: {
      required: [],
      optional: ['type', 'investment', 'withheld', 'institution_id', ...fileAccount.optional, 'description'],
      // The institution is not a field of the dialog: a file names it next to the account.
      labels: { institution_id: 'Institution', ...fileAccount.labels },
      aliases: fileAccount.aliases,
      // A file names an institution by its name; a Broker commission is an investment, as its checkbox shows.
      cells: {
        type: labelCell(typeOptions),
        investment: (investment: boolean, _choices, values) => (investment || values.type === 'broker' ? 'Yes' : 'No'),
        // An External commission is a withholding commission, as its checkbox shows.
        withheld: (withheld: boolean, _choices, values) =>
          withheld || values.account_id === EXTERNAL_ACCOUNT ? 'Yes' : 'No',
        institution_id: (id: string, choices) =>
          (choices.institutions ?? []).find((i) => String(i.id) === id)?.name ?? '',
      },
      controls: {
        ...fileAccount.controls,
        institution_id: ({ choices }) => ({
          start: '',
          render: ({ value, onChange }) => (
            <SearchSelect
              label="Institution"
              value={value as string}
              onChange={onChange}
              options={[NO_INSTITUTION, ...(choices.institutions ?? []).map((i) => institutionOption(i))]}
              searchPlaceholder="Search institution..."
            />
          ),
          text: (id) => (choices.institutions ?? []).find((i) => String(i.id) === id)?.name ?? '',
        }),
      },
    },
  });

export type CommissionsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
  /** Optional filters applied when opening the page. */
  initialFilters?: CommissionInitialFilter;
  /** Shows a back arrow before the title, to the report that deep-linked here. */
  back?: PageBack;
};

/** Data → Commissions (user-interface.md 5.10). */
export function CommissionsPage({ scope, onWrite, initialFilters, back }: CommissionsPageProps) {
  const { sort, ...filters } = initialFilters ?? {};
  const config = useMemo(() => commissionsConfig(), []);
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
