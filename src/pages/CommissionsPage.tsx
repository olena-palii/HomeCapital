import { useMemo } from 'react';
import { BanknoteArrowDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { InstitutionDto } from '@services';
import { Checkbox, MultiSelect, SearchMultiSelect, Select, ToggleGroup } from '../components/base';
import { FilterGroup } from '../components/data';
import type { Sort } from '../components/data';
import { DataPage } from './data/DataPage';
import type { DataScope } from './data/useDataPage';
import { enumOptions, yesNoAll } from './shared/options';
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

type CommissionFilter = RecordAccountFilter & {
  type: CommissionType[];
  investment: 'all' | 'yes' | 'no';
  withheld: 'all' | 'yes' | 'no';
  linked: LinkStatus;
};

export type CommissionInitialFilter = Partial<CommonFilter & CommissionFilter> & {
  sort?: Sort;
};

type CommissionValues = RecordAccountValues & {
  type: CommissionType;
  investment: boolean;
  withheld: boolean;
  linked?: boolean;
};

type CommissionChoices = RecordAccountChoices & {
  institutions: InstitutionDto[];
  usedInstitutions: string[];
};

const INSTITUTION_EXPORTED_IN_ITS_OWN_COLUMN = true;
const EXPORTS_EXTERNAL = true;

const typeIcons: Partial<Record<CommissionType, LucideIcon>> = {
  atm: BanknoteArrowDown,
  banking: kindIcons.bank,
  broker: kindIcons.broker,
};

const typeOptions = enumOptions(typeLabels).map((option) => ({ ...option, icon: typeIcons[option.value] }));

function takesBroker(accountId: string | undefined, choices: Partial<CommissionChoices>): boolean {
  if (!accountId || accountId === UNKNOWN_ACCOUNT) return true;
  const account = (choices.accounts ?? []).find((one) => String(one.id) === accountId);
  return !account || account.institution_kind === 'broker';
}

function usedInstitutions(choices: Partial<CommissionChoices>): InstitutionDto[] {
  const used = new Set(choices.usedInstitutions ?? []);
  return (choices.institutions ?? [])
    .filter((institution) => used.has(String(institution.id)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

function staysLinked(values: Partial<CommissionValues>): boolean {
  return values.linked === true && (values.withheld !== false || values.account_id === EXTERNAL_ACCOUNT);
}

function InstitutionCell({ name, kind }: { name?: string; kind?: InstitutionDto['kind'] }) {
  if (!name) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {kind && <KindIcon kind={kind} />}
      <span>{name}</span>
    </span>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- Reconciliation opens the dialogs of the page from its config.
export const commissionsConfig = (api: () => typeof window.api.commissions = () => window.api.commissions) =>
  recordPage<typeof window.api.commissions, CommissionFilter, CommissionValues, CommissionChoices>({
    api,
    title: 'Commissions',
    total: { label: 'Total Commissions' },
    refund: {
      name: 'Refund',
      plural: 'Refunds',
      past: 'Refunded',
      table: 'commissions',
      mirrored: ['type', 'investment', 'withheld'],
    },
    detailsTransaction: (row, page) =>
      row.transaction_id != null && <RecordTransaction table="commissions" id={row.id} version={page.answer} />,
    recordName: 'commission',
    validate: accountRequired,
    fileName: 'commissions',
    ...feeFor('commissions', (row) => row.withheld),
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
      accountColumn(!INSTITUTION_EXPORTED_IN_ITS_OWN_COLUMN, EXPORTS_EXTERNAL),
      amount,
      currency,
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
      { id: 'withheld', header: 'Withheld', detailLabel: 'Withholding Commission', kind: 'flag', sortable: true },
      {
        id: 'institution',
        header: 'Institution',
        kind: 'text',
        sortable: true,
        sortBy: 'institution_id',
        value: (row) => row.institution_name ?? null,
        render: (row) => <InstitutionCell name={row.institution_name} kind={row.institution_kind} />,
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
        account_id: [],
        type: [],
        investment: 'all',
        withheld: 'all',
        linked: 'all',
      },
      query: ({ institution_id, account_id, linked, ...rest }) => ({
        ...rest,
        institution_id: institution_id.map(Number),
        ...accountQuery({ institution_id, account_id }, false),
        linked: linkedQuery(linked),
      }),
      render: (value, onChange, { choices }) => (
        <>
          <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
            <SearchMultiSelect
              aria-label="Institutions"
              value={value.institution_id}
              onChange={(institution_id) =>
                onChange({
                  ...value,
                  institution_id,
                  account_id: keptAccounts(
                    choices,
                    { institution_id },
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
      toInput: (values) => ({
        ...('type' in values && { type: values.type }),
        ...accountInput(values, true),
        linked: undefined,
      }),
    },
    fields: ({ date, amount, description }) => [
      accountField({
        external: true,
        onPick: (account, { values, mode }, picked) => {
          if (picked === EXTERNAL_ACCOUNT) return { withheld: true };
          const { refund, refund_of_id: original } = values as { refund?: boolean; refund_of_id?: number | null };
          const refundKeepsTheTypeOfItsCommission = mode === 'edit' && original != null && Boolean(refund);
          return values.type === 'broker' &&
            account &&
            account.institution_kind !== 'broker' &&
            !refundKeepsTheTypeOfItsCommission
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
        render: ({ value, setValues, error, disabled, values }, { choices }) => (
          <Select
            label="Type"
            options={typeOptions.filter(
              (option) => option.value !== 'broker' || value === 'broker' || takesBroker(values.account_id, choices),
            )}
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
        render: ({ value, onChange, disabled, values }) => {
          const alwaysAnInvestment = values.type === 'broker' || staysLinked(values);
          return (
            <Checkbox
              label="Investment"
              checked={value || alwaysAnInvestment}
              onChange={onChange}
              disabled={disabled || alwaysAnInvestment}
            />
          );
        },
      },
      {
        id: 'withheld',
        label: 'Withholding Commission',
        defaultValue: true,
        render: ({ value, onChange, disabled, values }) => {
          const externalIsAlwaysWithheld = values.account_id === EXTERNAL_ACCOUNT;
          return (
            <Checkbox
              label="Withholding Commission"
              checked={value || externalIsAlwaysWithheld}
              onChange={onChange}
              disabled={disabled || externalIsAlwaysWithheld}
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
  });

export type CommissionsPageProps = {
  scope: DataScope;
  onWrite: () => void;
  initialFilters?: CommissionInitialFilter;
  back?: PageBack;
};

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
