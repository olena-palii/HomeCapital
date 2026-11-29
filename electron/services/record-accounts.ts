import type { AccountStatus, AccountType, FilterOptions, InstitutionKind, Origin, SortSpec } from '@db';
import { capitalize, ConvertedService, Field, ForeignIdField } from './core';
import type {
  ConvertibleRow,
  CreateInputOf,
  DuplicatePolicy,
  FilterDtoOf,
  ForeignIdSource,
  ImportOptions,
  ImportResult,
  Issue,
  ListSummary,
  Result,
  ServiceDescription,
  TableSelection,
  UpdateResult,
} from './core';
import { ACCOUNT_LABEL } from './accounts';
import type { AccountChoice, AccountCriteria, AccountDto, AccountService, LabelledAccount } from './accounts';

/** Columns of an import or export file that name the account of a record, each with what it holds. */
export const ACCOUNT_COLUMNS = {
  institution: (account: AccountChoice) => account.institution_name,
  account: (account: AccountChoice) => account.name,
  account_type: (account: AccountChoice) => capitalize(account.type),
  last_four: (account: AccountChoice) => account.last_four ?? '',
} as const;

export type AccountColumn = keyof typeof ACCOUNT_COLUMNS;

/** Header of the column an import adds to its file: the label of the account of each row, or why it has none. */
const ACCOUNT_CELL = '\u0000account';

/** Starts the added cell of a row whose account was not found; the reason follows. */
const NO_ACCOUNT = '\u0000no-account:';

/** Why an External record, one taken before the money reached any account, has no account. */
export const errorExternalAccount = 'External record cannot have an account';

/** An id list no row matches. */
const NO_IDS = [-1];

/** The account of a record and its institution, which listed rows carry; none for a record without an account. */
export type RecordAccountColumns = {
  institution_id?: number;
  institution_name?: string;
  institution_kind?: InstitutionKind;
  account_name?: string;
  account_type?: AccountType;
  last_four?: string | null;
  account_currency?: string | null;
  account_status?: AccountStatus;
};

/** Type-only: the list filter by the type of the account of a record, which the fields do not hold. */
export abstract class AccountTypeFilter extends Field {
  declare readonly filterInput: AccountType[];
}

/** Type-only: the list filter by the institution of the account of a record, which the fields do not hold. */
export abstract class AccountInstitutionFilter extends Field {
  declare readonly filterInput: number[];
}

/**
 * The optional account of a record: an id, named in lists by the label of the account; a record without one is of
 * the account Unknown, which the filter reads as `null`.
 * @param accounts - the accounts.
 */
export function recordAccountField(accounts: AccountService) {
  return accountField<number | null>(accounts);
}

/** The optional account of a record, whose filter takes values of `TFilter`. */
function accountField<TFilter>(accounts: AccountService) {
  return new ForeignIdField<LabelledAccount, undefined, TFilter>(
    'account_id',
    accounts as ForeignIdSource<LabelledAccount>,
    ACCOUNT_LABEL,
  ).nullable();
}

/** What the account filter reads as the External records: those taken before the money reached any account. */
export const EXTERNAL = 'external';

/**
 * The optional account of a record that may be External: the filter also takes `'external'` for the External
 * records, and `null` is then the records without an account that are not External.
 * @param accounts - the accounts.
 */
export function externalAccountField(accounts: AccountService) {
  return accountField<number | null | typeof EXTERNAL>(accounts);
}

/**
 * The columns of the account of each row.
 * @param rows - rows with an account id.
 * @param accounts - the accounts.
 * @returns the rows; one with an account also has its columns. A column the row has of its own, as the institution
 * of a commission, keeps the type of the row: with an account it is the institution of that account.
 */
export function withAccountColumns<R extends { account_id: number | null }>(
  rows: R[],
  accounts: AccountService,
): (R & Omit<RecordAccountColumns, keyof R>)[] {
  type Listed = R & Omit<RecordAccountColumns, keyof R>;
  const byId = new Map(accounts.choices().map((account) => [account.id, account]));
  return rows.map((row): Listed => {
    const account = row.account_id === null ? undefined : byId.get(row.account_id);
    if (!account) return row as Listed;
    const columns: RecordAccountColumns = {
      institution_id: account.institution_id,
      institution_name: account.institution_name,
      institution_kind: account.institution_kind,
      account_name: account.name,
      account_type: account.type,
      last_four: account.last_four,
      account_currency: account.currency,
      account_status: account.status,
    };
    return { ...row, ...columns };
  });
}

/**
 * Why a record cannot be in a currency: its account has another one.
 * @param accountCurrency - the currency of the account; none for a multi-currency account.
 * @param currency - the original currency of the record.
 */
export function accountCurrencyIssue(accountCurrency: string | null, currency: unknown): Issue | undefined {
  if (!accountCurrency || typeof currency !== 'string' || currency === accountCurrency) return undefined;
  return { field: 'original_currency', message: `${accountCurrency} Account is selected` };
}

/** Under the account of an edited record in another currency: the currency to set with that account. */
export const currencyToSet = (currency: string): Issue => ({
  field: 'account_id',
  message: `${currency} Original Currency must be set`,
});

type AccountRow = ConvertibleRow & { account_id: number | null };

/**
 * Service of a convertible table whose records have an optional account. A record on an account with a currency is
 * in that currency, and none is on a crypto account. Lists carry the columns of the account and filter, sort, and
 * search by it; files name it by its institution, type, name, and last four digits.
 */
export abstract class AccountRecordService<
  TRow extends AccountRow,
  TInsert,
  TFields extends Record<string, Field>,
  TSavedElsewhere = never,
  TSummary = ListSummary,
> extends ConvertedService<TRow, TInsert, TFields, TSavedElsewhere, TSummary> {
  protected abstract readonly accounts: AccountService;
  /** The table as messages name it: `Expenses`. */
  protected abstract readonly recordsName: string;
  /** The columns of a file that name the account, in the order of an import. */
  protected accountColumns: readonly AccountColumn[] = ['institution', 'account_type', 'account', 'last_four'];
  /** The column of a file whose text is the institution of the account. */
  protected institutionColumn = 'institution';
  /** Whether a file row names an account only when it gives the name or the last four digits of one. */
  protected accountNeedsName = false;

  /** Whether the records of the table may be External: taken before the money reached any account. */
  private get mayBeExternal(): boolean {
    return 'external' in this.fields;
  }

  /** The accounts the rows of the running import name, by the cell `importRows` added. */
  private importAccounts = new Map<string, AccountDto>();

  /**
   * The account of a row.
   * @param row - parsed row values; the account is an id, or in an import the cell `importRows` added.
   * @returns the account; none for a row without one.
   */
  protected accountOf(row: Record<string, unknown>): AccountDto | null {
    const cell = row.account_id;
    if (typeof cell === 'number') return this.accounts.get(cell);
    return typeof cell === 'string' ? (this.importAccounts.get(cell) ?? null) : null;
  }

  /** A record is not on a crypto account, and is in the currency of an account that has one. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.accountIssues(row)];
  }

  private accountIssues(row: Record<string, unknown>): Issue[] {
    const cell = row.account_id;
    if (typeof cell === 'string' && cell.startsWith(NO_ACCOUNT))
      return [{ field: 'account_id', message: cell.slice(NO_ACCOUNT.length) }];
    const account = this.accountOf(row);
    if (!account) return [];
    if (row.external === true) return [{ field: 'account_id', message: errorExternalAccount }];
    if (account.type === 'crypto') return [this.cryptoIssue()];
    const issue = accountCurrencyIssue(account.currency, row.original_currency);
    return issue ? [issue] : [];
  }

  private cryptoIssue(): Issue {
    return { field: 'account_id', message: `${this.recordsName} are not kept for crypto accounts` };
  }

  /** A record without an account may be sent with a `null` or blank one, as a form sends it. */
  override create(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    const { account_id: account, ...rest } = input as Record<string, unknown>;
    return super.create(account === null || account === '' ? (rest as CreateInputOf<TFields>) : input);
  }

  /**
   * A record edited into a currency other than the currency of its account fails under both fields: the account
   * names the currency to set.
   */
  override update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    const result = super.update(id, patch);
    if (result.ok) return result;
    const sent = (patch as Record<string, unknown>).account_id;
    const accountId = typeof sent === 'number' ? sent : sent === undefined ? this.get(id)?.account_id : null;
    const account = typeof accountId === 'number' ? this.accounts.get(accountId) : null;
    const wrong = account && accountCurrencyIssue(account.currency, '');
    const at = result.issues.findIndex(
      (issue) => issue.field === 'original_currency' && issue.message === wrong?.message,
    );
    if (!account?.currency || at < 0) return result;
    return {
      ok: false,
      issues: [...result.issues.slice(0, at), currencyToSet(account.currency), ...result.issues.slice(at)],
    };
  }

  /**
   * Updates the selected records. A currency is never changed unless the update names it: a record the update
   * would leave in another currency than its account is skipped whole and counted in `otherCurrency`.
   */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
  ): Result<UpdateResult> {
    const values = patch as Record<string, unknown>;
    if (values.account_id === undefined && values.original_currency === undefined && values.external === undefined)
      return super.batchUpdate(selection, patch);
    const target = typeof values.account_id === 'number' ? this.accounts.get(values.account_id) : null;
    if (target?.type === 'crypto') return { ok: false, issues: [this.cryptoIssue()] };
    const currency =
      typeof values.original_currency === 'string' ? values.original_currency.trim().toUpperCase() : undefined;
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
    // An External record has no account, whichever of the two the update sets.
    const leftExternal = (row: TRow) => (values.external ?? (row as { external?: boolean }).external) === true;
    const leftOnAccount = (row: TRow) => (values.account_id !== undefined ? target : row.account_id) != null;
    if (rows.some((row) => leftExternal(row) && leftOnAccount(row)))
      return { ok: false, issues: [{ field: 'account_id', message: errorExternalAccount }] };
    const kept = rows.filter((row) => {
      const account =
        values.account_id !== undefined ? target : row.account_id === null ? null : byId.get(row.account_id);
      return !accountCurrencyIssue(account?.currency ?? null, currency ?? row.original_currency);
    });
    const ids = kept.map((row) => row.id);
    const result = super.batchUpdate(kept.length === rows.length ? selection : ids, patch);
    if (!result.ok) return result;
    // A linked refund that lost its account, or stopped being External, follows its original again in what that
    // decided.
    if (values.account_id !== undefined || values.external !== undefined) this.followOriginals(ids);
    if (kept.length === rows.length) return result;
    return { ok: true, data: { ...result.data, otherCurrency: rows.length - kept.length } };
  }

  /** Lists records; each row with an account also has the columns of it and of its institution. */
  override list(
    options: Parameters<ConvertedService<TRow, TInsert, TFields, TSavedElsewhere, TSummary>['list']>[0] = {},
  ) {
    const result = super.list(options);
    return { ...result, items: withAccountColumns(result.items, this.accounts) };
  }

  /**
   * The ids of the accounts of every record, as text, whatever its year or the list's filters.
   * @param column - `account_id`; any other column as the table answers it.
   * @returns the ids, each once.
   */
  override options(column: string): string[] {
    if (column !== 'account_id') return super.options(column);
    return this.repository
      .distinct(['account_id'])
      .filter((row) => row.account_id !== null)
      .map((row) => String(row.account_id));
  }

  /**
   * The account filter takes the ids of accounts and `null` for the records without one; where records may be
   * External, also `'external'` for those, and `null` is then the records of Unknown only. The account type and
   * institution filters limit records to the accounts they match; search also finds a record by the name of its
   * institution, the name of its account, and its last four digits.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    const {
      account_id: chosen,
      account_type: types,
      ...own
    } = (filter ?? {}) as Record<string, unknown> & {
      account_id?: (number | null | typeof EXTERNAL)[];
      account_type?: AccountType[];
    };
    // A table with an institution of its own filters by that one.
    const ofAccount = !('institution_id' in this.fields);
    const institutionIds = ofAccount ? (own.institution_id as number[] | undefined) : undefined;
    if (ofAccount) delete own.institution_id;
    const options = super.toRepoFilter(own as FilterDtoOf<TFields>);
    const column = 'account_id' as keyof TRow;
    const oneOf = [...(options.oneOf ?? [])];
    const anyOf = [...(options.anyOf ?? [])];
    const ids = (chosen ?? []).filter((id): id is number => typeof id === 'number');
    // Where records may be External, Unknown is only the records without an account that are not.
    const unknown = { account_id: null, ...(this.mayBeExternal && { external: false }) } as Partial<TRow>;
    // External of a table whose records are never External matches none of them.
    const outside = chosen?.includes(EXTERNAL) ?? false;
    const apart = [
      ...(chosen?.includes(null) ? [{ filter: unknown }] : []),
      ...(outside && this.mayBeExternal ? [{ filter: { external: true } as unknown as Partial<TRow> }] : []),
    ];
    if (apart.length > 0) anyOf.push([...apart, { oneOf: [{ column, values: ids }] }]);
    else if (ids.length > 0 || outside) oneOf.push({ column, values: ids.length > 0 ? ids : NO_IDS });
    if (institutionIds?.length || types?.length) {
      const matching = this.accounts.idsMatching({ institutionIds, types });
      oneOf.push({ column, values: matching.length > 0 ? matching : NO_IDS });
    }
    const filtered = {
      ...options,
      oneOf: oneOf.length > 0 ? oneOf : undefined,
      anyOf: anyOf.length > 0 ? anyOf : undefined,
    };
    if (!options.search) return filtered;
    const accountIds = this.accounts.idsMatching({ term: options.search.term });
    if (accountIds.length === 0) return filtered;
    return {
      ...filtered,
      search: {
        ...options.search,
        orOneOf: [...(options.search.orOneOf ?? []), { column, values: accountIds }],
      },
    };
  }

  /**
   * Sorting by account orders records by institution name, then account name, then last four digits; the records
   * without an account come first, those of Unknown before the External ones.
   */
  protected override toRepoSort(sortBy?: keyof TRow, sortOrder?: 'asc' | 'desc'): SortSpec<TRow>[] {
    const sort = super.toRepoSort(sortBy, sortOrder);
    if (!sort.some((spec) => spec.column === 'account_id')) return sort;
    const rank = this.accounts.rank();
    // Where records may be External, those come right after the records of Unknown.
    const external = this.mayBeExternal;
    return sort.flatMap((spec) =>
      spec.column === 'account_id'
        ? [
            { ...spec, rank, nulls: spec.order === 'asc' ? ('first' as const) : ('last' as const) },
            ...(external ? [{ column: 'external', order: spec.order } as SortSpec<TRow>] : []),
          ]
        : [spec],
    );
  }

  /** What callers may send: an import file names the account by the account columns, none of them required. */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    const named: string[] = [...this.accountColumns];
    return {
      ...description,
      importFields: { required, optional: [...named, ...optional.filter((field) => !named.includes(field))] },
    };
  }

  /**
   * What a file row says of its account.
   * @param cell - the cell of the row under a column.
   * @returns the parts to look the account up by; none for a row that names no account.
   */
  private criteriaOf(cell: (column: string) => string): AccountCriteria | null {
    const criteria = {
      institution: cell(this.institutionColumn),
      type: cell('account_type'),
      name: cell('account'),
      last_four: cell('last_four'),
    };
    const named = this.accountNeedsName
      ? [criteria.name, criteria.last_four]
      : [criteria.institution, criteria.type, criteria.name, criteria.last_four];
    return named.some((part) => part.trim()) ? criteria : null;
  }

  /**
   * An import file names the account of a row by its institution, type, name, and last four digits. The row gets
   * the stored account they name; a row that names one that is not found, or several, fails; a row that names none
   * has no account. Nothing is added.
   */
  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    // With a mapping, a column it leaves out is not read.
    const keys = header.map((h) => (columns ? (columns[h] ?? '') : h));
    const at = (column: string) => {
      const index = keys.indexOf(column);
      return index >= 0 ? index : keys.indexOf(`${column}_id`);
    };
    const labels = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    this.importAccounts = new Map();
    // A file names an account on many rows: each account it names is looked up once.
    const lookups = new Map<string, ReturnType<AccountService['lookup']>>();
    const withAccount = [
      [...header, ACCOUNT_CELL],
      ...rows.map((row) => {
        const criteria = this.criteriaOf((column) => row[at(column)] ?? '');
        const cells = header.map((_, i) => row[i] ?? '');
        if (!criteria) return [...cells, ''];
        const key = JSON.stringify(criteria);
        const found = lookups.get(key) ?? this.accounts.lookup(criteria);
        lookups.set(key, found);
        const label = found.ok ? (labels.get(found.data.id) as string) : NO_ACCOUNT + found.issues[0].message;
        if (found.ok) this.importAccounts.set(label, found.data);
        return [...cells, label];
      }),
    ];
    // The file's own account column holds only the name; the account of a row is the added column.
    const mapped = Object.fromEntries(header.map((h, i) => [h, keys[i] === 'account' ? 'account_name' : keys[i]]));
    try {
      const result = super.importRows(withAccount, { ...opts, columns: { ...mapped, [ACCOUNT_CELL]: 'account_id' } });
      const drop = (table: string[][]) => table.map((row) => row.filter((_, i) => i !== header.length));
      return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
    } finally {
      this.importAccounts = new Map();
    }
  }

  /** A row that names an account is the same as a stored record on that account only. */
  protected override sameRecord(imported: TInsert, stored: TRow): boolean {
    const accountId = (imported as { account_id?: number | null }).account_id;
    return accountId == null || accountId === stored.account_id;
  }

  /** The columns of an export file that name the account of a record. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!this.accountColumns.includes(column as AccountColumn)) return super.formatField(column);
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const read = ACCOUNT_COLUMNS[column as AccountColumn];
    return (row) => {
      const account = byId.get(row.account_id as number);
      return account ? read(account) : '';
    };
  }
}
