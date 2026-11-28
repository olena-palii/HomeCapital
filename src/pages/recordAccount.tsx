// The optional account of a record, as the pages of Expenses, Incomes, Taxes, Commissions, and Dividends show it:
// its field, its column, its filters, and its parts in a file (user-interface.md 4.1, 5.1).

import type { AccountChoice } from '@services';
import { SearchSelect } from '../components/base';
import type { SearchOption } from '../components/base';
import type { Column, FieldControl, FormField, PageContext } from '../components/data';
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

/** The filters by account of a record page; `account_id` may hold `UNKNOWN_ACCOUNT`. */
export type RecordAccountFilter = AccountFilter;

/** The account of a record as its form holds it: empty in a new record, `UNKNOWN_ACCOUNT` for none. */
export type RecordAccountValues = { account_id: string };

/** The lists the field and the filters of the account take. */
export type RecordAccountChoices = AccountChoices;

export const accountFilterDefaults: RecordAccountFilter = { institution_id: [], account_type: [], account_id: [] };

/** A listed record with the columns of its account. */
type AccountRow = {
  account_id: number | null;
  account?: string | null;
  institution_name?: string;
  institution_kind?: AccountChoice['institution_kind'];
  account_name?: string;
  account_type?: AccountChoice['type'];
  account_currency?: string | null;
  last_four?: string | null;
};

/**
 * The backend's filter of the account filters: ids as numbers, and `null` for Unknown.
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
    account_id: account_id.map((id) => (id === UNKNOWN_ACCOUNT ? null : Number(id))),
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

/** The account of a record as the table and the details show it; Unknown for a record without one. */
function accountOf(row: AccountRow) {
  if (row.account_id === null) return <span className="text-text-muted">{UNKNOWN_ACCOUNT_LABEL}</span>;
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
 */
export function accountColumn<TRow extends AccountRow>(institution = true): Column<TRow> {
  return {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    sortBy: 'account_id',
    value: (row) => row.account ?? UNKNOWN_ACCOUNT_LABEL,
    // Everything that names the account, so an exported file is imported back into the same accounts.
    exportColumns: [
      ...(institution ? [{ id: 'institution', header: 'Institution' }] : []),
      { id: 'account_type', header: 'Account Type' },
      { id: 'account', header: 'Account Name' },
      { id: 'last_four', header: 'Last Four Digits' },
    ],
    render: (row) => accountOf(row),
    detail: (row) => accountOf(row),
  };
}

/** The account of a row as the form holds it. */
export function accountValuesOf(row: { account_id?: number | null }): RecordAccountValues {
  return { account_id: row.account_id == null ? UNKNOWN_ACCOUNT : String(row.account_id) };
}

/** The account as the backend takes it: Unknown is no account. */
export function accountInput(values: Partial<RecordAccountValues>): Record<string, unknown> {
  if (!('account_id' in values)) return {};
  const id = values.account_id;
  return { account_id: id && id !== UNKNOWN_ACCOUNT ? Number(id) : null };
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
  /** Other values a picked account sets: the type of a commission. */
  onPick?: (account: AccountChoice | undefined, control: FieldControl<string, TValues>) => Partial<TValues>;
};

/**
 * The Account field: Unknown, then the accounts that hold money. Add opens it empty, and the account, or Unknown, is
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
              ...options.onPick?.(account, control),
            } as Partial<TValues>);
          }}
          error={error}
          disabled={disabled}
          options={[unknownAccountOption, ...accounts.map((account) => accountOption(account))]}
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
 */
export function accountImport(institution = true) {
  const parts = ['account_type', 'account', 'last_four'];
  const controls = accountImportControls(undefined, moneyTypeOptions);
  if (!institution) delete controls.institution;
  const { institution: institutionLabel, ...labels } = accountParts;
  return {
    optional: institution ? ['institution', ...parts] : parts,
    labels: institution ? { institution: institutionLabel, ...labels } : labels,
    // A file may name the account as the table does; the Accounts page calls the last four digits Number.
    aliases: { account: ['Account'], last_four: ['Number'] },
    controls,
  };
}
