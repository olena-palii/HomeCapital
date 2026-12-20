import type { AccountChoice } from '@services';
import { SearchSelect } from '../../components/base';
import type { SearchOption } from '../../components/base';
import type { Column, FieldControl, FormField, PageContext } from '../../components/data';
import { AccountLabel } from './AccountLabel';
import type { AccountChoices, AccountFilter } from './accountFilters';
import { accountOption } from './accountOption';

export const UNKNOWN_ACCOUNT = 'unknown';

export const UNKNOWN_ACCOUNT_LABEL = 'Unknown';

export const unknownAccountOption: SearchOption = { value: UNKNOWN_ACCOUNT, label: UNKNOWN_ACCOUNT_LABEL };

export const EXTERNAL_ACCOUNT = 'external';

export const EXTERNAL_ACCOUNT_LABEL = 'External';

export const externalAccountOption: SearchOption = { value: EXTERNAL_ACCOUNT, label: EXTERNAL_ACCOUNT_LABEL };

export type RecordAccountFilter = AccountFilter;

export type RecordAccountValues = { account_id: string };

export type RecordAccountChoices = AccountChoices;

export const accountFilterDefaults: RecordAccountFilter = { institution_id: [], account_id: [] };

type AccountRow = {
  account_id: number | null;
  external?: boolean;
  account?: string | null;
  institution_name?: string;
  institution_kind?: AccountChoice['institution_kind'];
  account_name?: string;
  account_currency?: string | null;
  account_number?: string | null;
  iban?: string | null;
};

export function accountQuery({ institution_id, account_id }: RecordAccountFilter, sendInstitutions = true): object {
  return {
    ...(sendInstitutions && { institution_id: institution_id.map(Number) }),
    account_id: account_id.map((id) =>
      id === UNKNOWN_ACCOUNT ? null : id === EXTERNAL_ACCOUNT ? EXTERNAL_ACCOUNT : Number(id),
    ),
  };
}

export function accountChoices(options: (column: string) => Promise<string[]>) {
  return {
    accounts: () => window.api.accounts.choices(),
    usedAccounts: () => options('account_id'),
  };
}

const nameWithoutAccount = (row: AccountRow) => (row.external ? EXTERNAL_ACCOUNT_LABEL : UNKNOWN_ACCOUNT_LABEL);

function accountOf(row: AccountRow) {
  if (row.account_id === null)
    return <span className={row.external ? 'text-text-secondary' : 'text-text-muted'}>{nameWithoutAccount(row)}</span>;
  return (
    <AccountLabel
      institutionName={row.institution_name ?? ''}
      institutionKind={row.institution_kind}
      name={row.account_name ?? ''}
      currency={row.account_currency}
      accountNumber={row.account_number}
      iban={row.iban}
    />
  );
}

export function accountColumn<TRow extends AccountRow>(exportInstitution = true, exportExternal = false): Column<TRow> {
  return {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    sortBy: 'account_id',
    value: (row) => row.account ?? nameWithoutAccount(row),
    exportColumns: [
      ...(exportInstitution ? [{ id: 'institution', header: 'Institution' }] : []),
      { id: 'account', header: 'Account Name' },
      { id: 'account_number', header: 'Account Number' },
      ...(exportExternal ? [{ id: 'external', header: EXTERNAL_ACCOUNT_LABEL }] : []),
    ],
    render: (row) => accountOf(row),
    detail: (row) => accountOf(row),
  };
}

export function accountValuesOf(row: { account_id?: number | string | null; external?: boolean }): RecordAccountValues {
  if (row.external) return { account_id: EXTERNAL_ACCOUNT };
  return { account_id: row.account_id == null ? UNKNOWN_ACCOUNT : String(row.account_id) };
}

export function accountInput(values: Partial<RecordAccountValues>, sendExternal = false): Record<string, unknown> {
  if (!('account_id' in values)) return {};
  const id = values.account_id;
  const isExternal = id === EXTERNAL_ACCOUNT;
  return {
    account_id: id && id !== UNKNOWN_ACCOUNT && !isExternal ? Number(id) : null,
    ...(sendExternal && { external: isExternal }),
  };
}

export function sharedAccount(shared: Record<string, unknown>): Record<string, unknown> {
  return shared.external === true && shared.account_id === null ? { ...shared, account_id: EXTERNAL_ACCOUNT } : shared;
}

export function accountRequired(values: Partial<RecordAccountValues>): { field: string; message: string }[] {
  return 'account_id' in values && !values.account_id ? [{ field: 'account_id', message: 'Account is required' }] : [];
}

function currencyOf(accounts: AccountChoice[], accountId: string): string | null {
  return accounts.find((account) => String(account.id) === accountId)?.currency ?? null;
}

type AccountFieldOptions<TValues, TChoices> = {
  accounts?: (choices: Partial<TChoices>, values: TValues) => AccountChoice[];
  onPick?: (
    account: AccountChoice | undefined,
    control: FieldControl<string, TValues>,
    picked: string,
  ) => Partial<TValues>;
  external?: boolean;
};

export function accountField<
  TValues extends RecordAccountValues & { original_currency: string },
  TChoices extends RecordAccountChoices,
>(options: AccountFieldOptions<TValues, TChoices> = {}): FormField<TValues, 'account_id', TChoices> {
  return {
    id: 'account_id',
    label: 'Account',
    defaultValue: '',
    render: (control, { choices }: PageContext<TChoices>) => {
      const { value, values, setValues, error, disabled, mode } = control;
      const accounts = options.accounts?.(choices, values) ?? choices.accounts ?? [];
      return (
        <SearchSelect
          label="Account"
          required
          value={value || undefined}
          onChange={(account_id) => {
            const account = accounts.find((one) => String(one.id) === account_id);
            const currency = mode === 'add' ? currencyOf(accounts, account_id) : null;
            setValues({
              account_id,
              ...(currency && { original_currency: currency }),
              ...options.onPick?.(account, control, account_id),
            } as Partial<TValues>);
          }}
          error={error}
          disabled={disabled}
          options={[
            unknownAccountOption,
            ...(options.external ? [externalAccountOption] : []),
            ...accounts.map((account) => accountOption(account)),
          ]}
          placeholder="Select account..."
          searchPlaceholder="Search account..."
        />
      );
    },
  };
}
