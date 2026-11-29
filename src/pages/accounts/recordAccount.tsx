// The optional account of a record, as the pages of Expenses, Incomes, Taxes, Commissions, and Dividends show it:
// its field, its column, its filters, and its parts in a file (user-interface.md 4.1, 5.1).

import type { AccountChoice } from '@services';
import { Checkbox, SearchSelect } from '../../components/base';
import type { SearchOption } from '../../components/base';
import type { Column, FieldControl, FormField, PageContext } from '../../components/data';
import { AccountLabel } from './AccountLabel';
import type { AccountChoices, AccountFilter } from './accountFilters';
import { accountImportControls, accountParts } from './accountImport';
import { accountOption } from './accountOption';
import { holdsMoney, moneyTypeOptions } from './accounts';

/** The value of the account Unknown in the field and the filter: a record without an account. */
export const UNKNOWN_ACCOUNT = 'unknown';

/** How a record without an account names its account. */
export const UNKNOWN_ACCOUNT_LABEL = 'Unknown';

/** The first option of the Account field and filter: no account. */
export const unknownAccountOption: SearchOption = { value: UNKNOWN_ACCOUNT, label: UNKNOWN_ACCOUNT_LABEL };

/**
 * The value of External in the field and the filter of a page of taxes or commissions: a record taken before the
 * money reached any account.
 */
export const EXTERNAL_ACCOUNT = 'external';

/** How an External record names its account. */
export const EXTERNAL_ACCOUNT_LABEL = 'External';

/** The option of the Account field and filter after Unknown, on a page whose records may be External. */
export const externalAccountOption: SearchOption = { value: EXTERNAL_ACCOUNT, label: EXTERNAL_ACCOUNT_LABEL };

/** The filters by account of a record page; `account_id` may hold `UNKNOWN_ACCOUNT` and `EXTERNAL_ACCOUNT`. */
export type RecordAccountFilter = AccountFilter;

/**
 * The account of a record as its form holds it: empty in a new record, `UNKNOWN_ACCOUNT` for none, and
 * `EXTERNAL_ACCOUNT` for an External record.
 */
export type RecordAccountValues = { account_id: string };

/** The lists the field and the filters of the account take. */
export type RecordAccountChoices = AccountChoices;

export const accountFilterDefaults: RecordAccountFilter = { institution_id: [], account_type: [], account_id: [] };

/** A listed record with the columns of its account. */
type AccountRow = {
  account_id: number | null;
  /** On a page of taxes or commissions: whether the record was taken before the money reached any account. */
  external?: boolean;
  account?: string | null;
  institution_name?: string;
  institution_kind?: AccountChoice['institution_kind'];
  account_name?: string;
  account_type?: AccountChoice['type'];
  account_currency?: string | null;
  last_four?: string | null;
};

/**
 * The backend's filter of the account filters: ids as numbers, `null` for Unknown, and External as it is.
 * @param filter - the chosen accounts, account types, and institutions.
 * @param institution - false on a page with an institution filter of its own, which sends it itself.
 */
export function accountQuery(
  { institution_id, account_type, account_id }: RecordAccountFilter,
  institution = true,
): object {
  return {
    ...(institution && { institution_id: institution_id.map(Number) }),
    account_type,
    account_id: account_id.map((id) =>
      id === UNKNOWN_ACCOUNT ? null : id === EXTERNAL_ACCOUNT ? EXTERNAL_ACCOUNT : Number(id),
    ),
  };
}

/**
 * The lists of the account field and filters: every account that holds money, and the accounts of the records.
 * @param options - the `options` of the backend of the page.
 */
export function accountChoices(options: (column: string) => Promise<string[]>) {
  return {
    // A crypto account takes no record of these pages: it is offered nowhere on them.
    accounts: () => window.api.accounts.choices().then((accounts) => accounts.filter(holdsMoney)),
    usedAccounts: () => options('account_id'),
  };
}

/** How a record without an account names it: External, or Unknown. */
const withoutAccount = (row: AccountRow) => (row.external ? EXTERNAL_ACCOUNT_LABEL : UNKNOWN_ACCOUNT_LABEL);

/**
 * The account of a record as the table and the details show it; for a record without one External, or Unknown
 * muted.
 */
function accountOf(row: AccountRow) {
  if (row.account_id === null)
    return <span className={row.external ? 'text-text-secondary' : 'text-text-muted'}>{withoutAccount(row)}</span>;
  return (
    <AccountLabel
      institutionName={row.institution_name ?? ''}
      institutionKind={row.institution_kind}
      name={row.account_name ?? ''}
      type={row.account_type}
      currency={row.account_currency}
      lastFour={row.last_four}
    />
  );
}

/**
 * The Account column of a record page; the backend sorts by the institution and the name of the account.
 * @param institution - false on a page with an institution column of its own, which a file has next to the account.
 * @param external - true on a page whose records may be External: a file says so in a column of its own.
 */
export function accountColumn<TRow extends AccountRow>(institution = true, external = false): Column<TRow> {
  return {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    sortBy: 'account_id',
    value: (row) => row.account ?? withoutAccount(row),
    // Everything that names the account, so an exported file is imported back into the same accounts.
    exportColumns: [
      ...(institution ? [{ id: 'institution', header: 'Institution' }] : []),
      { id: 'account_type', header: 'Account Type' },
      { id: 'account', header: 'Account Name' },
      { id: 'last_four', header: 'Last Four Digits' },
      ...(external ? [{ id: 'external', header: EXTERNAL_ACCOUNT_LABEL }] : []),
    ],
    render: (row) => accountOf(row),
    detail: (row) => accountOf(row),
  };
}

/**
 * The account of a row as the form holds it.
 * @param row - a listed record, or what the selected records of a bulk update share: External is then the account.
 */
export function accountValuesOf(row: { account_id?: number | string | null; external?: boolean }): RecordAccountValues {
  if (row.external) return { account_id: EXTERNAL_ACCOUNT };
  return { account_id: row.account_id == null ? UNKNOWN_ACCOUNT : String(row.account_id) };
}

/**
 * The account as the backend takes it: Unknown is no account.
 * @param values - the values of the form.
 * @param external - true on a page whose records may be External: the account then says whether the record is.
 */
export function accountInput(values: Partial<RecordAccountValues>, external = false): Record<string, unknown> {
  if (!('account_id' in values)) return {};
  const id = values.account_id;
  const outside = id === EXTERNAL_ACCOUNT;
  return {
    account_id: id && id !== UNKNOWN_ACCOUNT && !outside ? Number(id) : null,
    ...(external && { external: outside }),
  };
}

/**
 * What the selected records of a bulk update share, with External as their account when all of them are External:
 * the backend answers no account for them, as for the records of Unknown.
 * @param shared - the answer of `batchValues`.
 */
export function sharedAccount(shared: Record<string, unknown>): Record<string, unknown> {
  return shared.external === true && shared.account_id === null ? { ...shared, account_id: EXTERNAL_ACCOUNT } : shared;
}

/**
 * The form asks for the account to be chosen by hand, Unknown included: an account left empty is not saved, so a
 * record without an account is always a choice.
 */
export function accountRequired(values: Partial<RecordAccountValues>): { field: string; message: string }[] {
  return 'account_id' in values && !values.account_id ? [{ field: 'account_id', message: 'Account is required' }] : [];
}

/** The currency of the account of this value; none for a multi-currency account or no account. */
function currencyOf(accounts: AccountChoice[], accountId: string): string | null {
  return accounts.find((account) => String(account.id) === accountId)?.currency ?? null;
}

type AccountFieldOptions<TValues, TChoices> = {
  /** The accounts the field offers, when not every account: the accounts of the broker of a dividend. */
  accounts?: (choices: Partial<TChoices>, values: TValues) => AccountChoice[];
  /** Other values a picked account sets: the type of a commission. `picked` is the value of the chosen option. */
  onPick?: (
    account: AccountChoice | undefined,
    control: FieldControl<string, TValues>,
    picked: string,
  ) => Partial<TValues>;
  /** True on a page whose records may be External: the list offers External after Unknown. */
  external?: boolean;
};

/**
 * The Account field: Unknown, External where records may be, then the accounts that hold money. Add opens it empty, and the account, or Unknown, is
 * chosen by hand (`accountRequired`). In Add an account with a currency sets the Original Currency.
 * @param options - what a page changes of it.
 */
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

/**
 * The parts that name the account in an import file, none of them required.
 * @param institution - false on a page whose file names the institution by a field of its own.
 * @param external - true on a page whose records may be External: a file says so in a yes / no column.
 */
export function accountImport(institution = true, external = false) {
  const parts = ['account_type', 'account', 'last_four', ...(external ? ['external'] : [])];
  const controls = accountImportControls(undefined, moneyTypeOptions);
  if (!institution) delete controls.institution;
  if (external)
    controls.external = () => ({
      start: false,
      render: ({ value, onChange }) => (
        <Checkbox label={EXTERNAL_ACCOUNT_LABEL} checked={Boolean(value)} onChange={onChange} />
      ),
      text: (value) => (value ? 'Yes' : 'No'),
    });
  const { institution: institutionLabel, ...named } = accountParts;
  const labels = { ...named, ...(external && { external: EXTERNAL_ACCOUNT_LABEL }) };
  return {
    optional: institution ? ['institution', ...parts] : parts,
    labels: institution ? { institution: institutionLabel, ...labels } : labels,
    // A file may name the account as the table does; the Accounts page calls the last four digits Number.
    aliases: { account: ['Account'], last_four: ['Number'] },
    controls,
  };
}
