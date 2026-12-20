import type { AccountStatus, FilterOptions, InstitutionKind, Origin, SortSpec } from '@db';
import { z } from 'zod';
import { ConvertedService, errorNotFound, Field, ForeignIdField } from './core';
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

export const ACCOUNT_COLUMNS = {
  institution: (account: AccountChoice) => account.institution_name,
  account: (account: AccountChoice) => account.name,
  account_number: (account: AccountChoice) => account.account_number ?? account.iban ?? '',
} as const;

export type AccountColumn = keyof typeof ACCOUNT_COLUMNS;

const IMPORT_ACCOUNT_HEADER = '\u0000account';

const NO_ACCOUNT_PREFIX = '\u0000no-account:';

export const errorExternalAccount = 'External record cannot have an account';

const MATCH_NO_ROWS = [-1];

const UNREAD_COLUMN = '';

export type RecordAccountColumns = {
  institution_id?: number;
  institution_name?: string;
  institution_kind?: InstitutionKind;
  account_name?: string;
  account_number?: string | null;
  iban?: string | null;
  account_currency?: string | null;
  account_status?: AccountStatus;
};

export abstract class AccountInstitutionFilter extends Field {
  declare readonly filterInput: number[];
}

export function recordAccountField(accounts: AccountService) {
  return accountField<number | null>(accounts);
}

function accountField<TFilter>(accounts: AccountService) {
  return new ForeignIdField<LabelledAccount, undefined, TFilter>(
    'account_id',
    accounts as ForeignIdSource<LabelledAccount>,
    ACCOUNT_LABEL,
  ).nullable();
}

export const EXTERNAL = 'external';

export function externalAccountField(accounts: AccountService) {
  return accountField<number | null | typeof EXTERNAL>(accounts);
}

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
      account_number: account.account_number,
      iban: account.iban,
      account_currency: account.currency,
      account_status: account.status,
    };
    return { ...row, ...columns };
  });
}

export function accountCurrencyIssue(accountCurrency: string | null, currency: unknown): Issue | undefined {
  if (!accountCurrency || typeof currency !== 'string' || currency === accountCurrency) return undefined;
  return { field: 'original_currency', message: `${accountCurrency} Account is selected` };
}

export const currencyToSet = (currency: string): Issue => ({
  field: 'account_id',
  message: `${currency} Original Currency must be set`,
});

export function accountInstitution<TRow>(
  options: FilterOptions<TRow>,
  accounts: AccountService,
  institutionIds: number[] | undefined,
): FilterOptions<TRow> {
  if (!institutionIds?.length) return options;
  const ids = accounts.idsMatching({ institutionIds });
  const column = 'account_id' as keyof TRow;
  return { ...options, oneOf: [...(options.oneOf ?? []), { column, values: ids.length > 0 ? ids : MATCH_NO_ROWS }] };
}

export function accountSearch<TRow>(options: FilterOptions<TRow>, accounts: AccountService): FilterOptions<TRow> {
  if (!options.search) return options;
  const ids = accounts.idsMatching({ term: options.search.term });
  if (ids.length === 0) return options;
  const column = 'account_id' as keyof TRow;
  return {
    ...options,
    search: { ...options.search, orOneOf: [...(options.search.orOneOf ?? []), { column, values: ids }] },
  };
}

export function sortByAccount<TRow>(sort: SortSpec<TRow>[], accounts: AccountService): SortSpec<TRow>[] {
  if (!sort.some((spec) => spec.column === 'account_id')) return sort;
  const rank = accounts.rank();
  return sort.map((spec) => (spec.column === 'account_id' ? { ...spec, rank } : spec));
}

export function accountColumnFormatter(
  column: AccountColumn,
  accounts: AccountService,
): (row: Record<string, unknown>) => string {
  const byId = new Map(accounts.choices().map((account) => [account.id, account]));
  const read = ACCOUNT_COLUMNS[column];
  return (row) => {
    const account = byId.get(row.account_id as number);
    return account ? read(account) : '';
  };
}

export const ACCOUNT_ID_CELL = '\u0000account-id';

const NO_ACCOUNT_ID_PREFIX = '\u0000no-account-id:';

export function noAccountCell(reason: string): string {
  return NO_ACCOUNT_ID_PREFIX + reason;
}

export class AccountIdCellField extends Field {
  declare readonly filterInput: number[];

  constructor() {
    const id = z.number().int().positive();
    super(id, id.optional(), z.string(), z.string().optional());
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }

  toRepoOneOf(input: number[] | undefined): number[] | undefined {
    return input && input.length > 0 ? input : undefined;
  }
}

export function accountOfCell(cell: unknown, find: (id: number) => AccountDto | null): Result<AccountDto> {
  const fail = (message: string): Result<never> => ({ ok: false, issues: [{ field: 'account_id', message }] });
  if (typeof cell === 'string' && cell.startsWith(NO_ACCOUNT_ID_PREFIX))
    return fail(cell.slice(NO_ACCOUNT_ID_PREFIX.length));
  const account = find(Number(cell));
  return account ? { ok: true, data: account } : fail(errorNotFound(Number(cell)));
}

export function withAccountIdCells(
  data: string[][],
  columns: Partial<Record<string, string>> | undefined,
  accounts: AccountService,
): { data: string[][]; columns: Record<string, string> } {
  const [header = [], ...rows] = data;
  const keys = header.map((h) => (columns ? (columns[h] ?? UNREAD_COLUMN) : h));
  const cell = (row: string[], key: AccountColumn) => row[keys.indexOf(key)] ?? '';
  const lookupOncePerCriteria = new Map<string, ReturnType<AccountService['lookup']>>();
  const withAccount = [
    [...header, ACCOUNT_ID_CELL],
    ...rows.map((row) => {
      const criteria = {
        institution: cell(row, 'institution'),
        name: cell(row, 'account'),
        number: cell(row, 'account_number'),
      };
      const key = JSON.stringify(criteria);
      const found = lookupOncePerCriteria.get(key) ?? accounts.lookup(criteria);
      lookupOncePerCriteria.set(key, found);
      return [
        ...header.map((_, i) => row[i] ?? ''),
        found.ok ? String(found.data.id) : noAccountCell(found.issues[0].message),
      ];
    }),
  ];
  const accountColumnNames = Object.keys(ACCOUNT_COLUMNS);
  const fileAccountColumnsUnread = Object.fromEntries(
    header.map((h, i) => [h, accountColumnNames.includes(keys[i]) ? UNREAD_COLUMN : keys[i]]),
  );
  return { data: withAccount, columns: { ...fileAccountColumnsUnread, [ACCOUNT_ID_CELL]: 'account_id' } };
}

export function withoutAddedColumns<R extends ImportResult>(
  result: R,
  fileColumnCount: number,
  addedColumnCount: number,
): R {
  const fileColumnsOnly = (table: string[][]) => table.map((cells) => cells.slice(0, fileColumnCount));
  const fileColumnsThenError = (cells: string[]) => [
    ...cells.slice(0, fileColumnCount),
    ...cells.slice(fileColumnCount + addedColumnCount),
  ];
  return {
    ...result,
    duplicateRows: fileColumnsOnly(result.duplicateRows),
    failedRows: result.failedRows.map(fileColumnsThenError),
    ...(result.changedRows ? { changedRows: fileColumnsOnly(result.changedRows) } : {}),
  };
}

type AccountRow = ConvertibleRow & { account_id: number | null };

export abstract class AccountRecordService<
  TRow extends AccountRow,
  TInsert,
  TFields extends Record<string, Field>,
  TSavedElsewhere = never,
  TSummary = ListSummary,
> extends ConvertedService<TRow, TInsert, TFields, TSavedElsewhere, TSummary> {
  protected abstract readonly accounts: AccountService;
  protected abstract readonly recordsName: string;
  protected accountColumns: readonly AccountColumn[] = ['institution', 'account', 'account_number'];
  protected institutionColumn = 'institution';
  protected accountNeedsName = false;

  private get mayBeExternal(): boolean {
    return 'external' in this.fields;
  }

  private accountsOfRunningImport = new Map<string, AccountDto>();

  protected accountOf(row: Record<string, unknown>): AccountDto | null {
    const accountIdOrImportLabel = row.account_id;
    if (typeof accountIdOrImportLabel === 'number') return this.accounts.get(accountIdOrImportLabel);
    return typeof accountIdOrImportLabel === 'string'
      ? (this.accountsOfRunningImport.get(accountIdOrImportLabel) ?? null)
      : null;
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.accountIssues(row)];
  }

  private accountIssues(row: Record<string, unknown>): Issue[] {
    const accountIdOrImportLabel = row.account_id;
    if (typeof accountIdOrImportLabel === 'string' && accountIdOrImportLabel.startsWith(NO_ACCOUNT_PREFIX))
      return [{ field: 'account_id', message: accountIdOrImportLabel.slice(NO_ACCOUNT_PREFIX.length) }];
    const account = this.accountOf(row);
    if (!account) return [];
    if (row.external === true) return [{ field: 'account_id', message: errorExternalAccount }];
    const issue = accountCurrencyIssue(account.currency, row.original_currency);
    return issue ? [issue] : [];
  }

  override create(input: CreateInputOf<TFields>): Result<TRow | TSavedElsewhere> {
    const { account_id: account, ...rest } = input as Record<string, unknown>;
    const formSentNoAccount = account === null || account === '';
    return super.create(formSentNoAccount ? (rest as CreateInputOf<TFields>) : input);
  }

  override update(id: number, patch: Partial<CreateInputOf<TFields>>): Result<TRow | TSavedElsewhere> {
    const result = super.update(id, patch);
    if (result.ok) return result;
    const sent = (patch as Record<string, unknown>).account_id;
    const accountId = typeof sent === 'number' ? sent : sent === undefined ? this.get(id)?.account_id : null;
    const account = typeof accountId === 'number' ? this.accounts.get(accountId) : null;
    const otherCurrencyIssue = account && accountCurrencyIssue(account.currency, '');
    const currencyIssueAt = result.issues.findIndex(
      (issue) => issue.field === 'original_currency' && issue.message === otherCurrencyIssue?.message,
    );
    if (!account?.currency || currencyIssueAt < 0) return result;
    return {
      ok: false,
      issues: [
        ...result.issues.slice(0, currencyIssueAt),
        currencyToSet(account.currency),
        ...result.issues.slice(currencyIssueAt),
      ],
    };
  }

  override batchUpdate(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
  ): Result<UpdateResult> {
    return this.skippingLocked(selection, patch, (rows, changes) => this.batchUpdateOnAccounts(rows, changes));
  }

  private batchUpdateOnAccounts(
    selection: TableSelection<FilterDtoOf<TFields>, TRow>,
    patch: Partial<CreateInputOf<TFields>>,
  ): Result<UpdateResult> {
    const values = patch as Record<string, unknown>;
    if (values.account_id === undefined && values.original_currency === undefined && values.external === undefined)
      return super.batchUpdate(selection, patch);
    const target = typeof values.account_id === 'number' ? this.accounts.get(values.account_id) : null;
    const currency =
      typeof values.original_currency === 'string' ? values.original_currency.trim().toUpperCase() : undefined;
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const rows = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
    const leftExternal = (row: TRow) => (values.external ?? (row as { external?: boolean }).external) === true;
    const leftOnAccount = (row: TRow) => (values.account_id !== undefined ? target : row.account_id) != null;
    const externalLeftOnAccount = rows.some((row) => leftExternal(row) && leftOnAccount(row));
    if (externalLeftOnAccount) return { ok: false, issues: [{ field: 'account_id', message: errorExternalAccount }] };
    const kept = rows.filter((row) => {
      const account =
        values.account_id !== undefined ? target : row.account_id === null ? null : byId.get(row.account_id);
      return !accountCurrencyIssue(account?.currency ?? null, currency ?? row.original_currency);
    });
    const ids = kept.map((row) => row.id);
    const result = super.batchUpdate(kept.length === rows.length ? selection : ids, patch);
    if (!result.ok) return result;
    const refundsMayFollowOriginalsAgain = values.account_id !== undefined || values.external !== undefined;
    if (refundsMayFollowOriginalsAgain) this.followOriginals(ids);
    if (kept.length === rows.length) return result;
    return { ok: true, data: { ...result.data, otherCurrency: rows.length - kept.length } };
  }

  override list(
    options: Parameters<ConvertedService<TRow, TInsert, TFields, TSavedElsewhere, TSummary>['list']>[0] = {},
  ) {
    const result = super.list(options);
    return { ...result, items: withAccountColumns(result.items, this.accounts) };
  }

  override options(column: string): string[] {
    if (column !== 'account_id') return super.options(column);
    return this.repository
      .distinct(['account_id'])
      .filter((row) => row.account_id !== null)
      .map((row) => String(row.account_id));
  }

  protected override toRepoFilter(filter: FilterDtoOf<TFields>): FilterOptions<TRow> {
    const { account_id: chosen, ...own } = (filter ?? {}) as Record<string, unknown> & {
      account_id?: (number | null | typeof EXTERNAL)[];
    };
    const filtersByAccountInstitution = !('institution_id' in this.fields);
    const institutionIds = filtersByAccountInstitution ? (own.institution_id as number[] | undefined) : undefined;
    if (filtersByAccountInstitution) delete own.institution_id;
    const options = super.toRepoFilter(own as FilterDtoOf<TFields>);
    const column = 'account_id' as keyof TRow;
    const oneOf = [...(options.oneOf ?? [])];
    const anyOf = [...(options.anyOf ?? [])];
    const ids = (chosen ?? []).filter((id): id is number => typeof id === 'number');
    const unknownNotExternal = { account_id: null, ...(this.mayBeExternal && { external: false }) } as Partial<TRow>;
    const externalChosen = chosen?.includes(EXTERNAL) ?? false;
    const withoutAccount = [
      ...(chosen?.includes(null) ? [{ filter: unknownNotExternal }] : []),
      ...(externalChosen && this.mayBeExternal ? [{ filter: { external: true } as unknown as Partial<TRow> }] : []),
    ];
    if (withoutAccount.length > 0) anyOf.push([...withoutAccount, { oneOf: [{ column, values: ids }] }]);
    else if (ids.length > 0 || externalChosen) oneOf.push({ column, values: ids.length > 0 ? ids : MATCH_NO_ROWS });
    const filtered = {
      ...options,
      oneOf: oneOf.length > 0 ? oneOf : undefined,
      anyOf: anyOf.length > 0 ? anyOf : undefined,
    };
    return accountSearch(accountInstitution(filtered, this.accounts, institutionIds), this.accounts);
  }

  protected override toRepoSort(sortBy?: keyof TRow, sortOrder?: 'asc' | 'desc'): SortSpec<TRow>[] {
    const sort = super.toRepoSort(sortBy, sortOrder);
    if (!sort.some((spec) => spec.column === 'account_id')) return sort;
    const rank = this.accounts.rank();
    const externalAfterUnknown = this.mayBeExternal;
    return sort.flatMap((spec) =>
      spec.column === 'account_id'
        ? [
            { ...spec, rank, nulls: spec.order === 'asc' ? ('first' as const) : ('last' as const) },
            ...(externalAfterUnknown ? [{ column: 'external', order: spec.order } as SortSpec<TRow>] : []),
          ]
        : [spec],
    );
  }

  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    const named: string[] = [...this.accountColumns];
    return {
      ...description,
      importFields: { required, optional: [...named, ...optional.filter((field) => !named.includes(field))] },
    };
  }

  private criteriaOf(cell: (column: string) => string): AccountCriteria | null {
    const criteria = {
      institution: cell(this.institutionColumn),
      name: cell('account'),
      number: cell('account_number'),
    };
    const named = this.accountNeedsName
      ? [criteria.name, criteria.number]
      : [criteria.institution, criteria.name, criteria.number];
    return named.some((part) => part.trim()) ? criteria : null;
  }

  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    const keys = header.map((h) => (columns ? (columns[h] ?? UNREAD_COLUMN) : h));
    const at = (column: string) => {
      const index = keys.indexOf(column);
      return index >= 0 ? index : keys.indexOf(`${column}_id`);
    };
    const labels = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    this.accountsOfRunningImport = new Map();
    const lookupOncePerCriteria = new Map<string, ReturnType<AccountService['lookup']>>();
    const withAccount = [
      [...header, IMPORT_ACCOUNT_HEADER],
      ...rows.map((row) => {
        const criteria = this.criteriaOf((column) => row[at(column)] ?? '');
        const cells = header.map((_, i) => row[i] ?? '');
        if (!criteria) return [...cells, ''];
        const key = JSON.stringify(criteria);
        const found = lookupOncePerCriteria.get(key) ?? this.accounts.lookup(criteria);
        lookupOncePerCriteria.set(key, found);
        const label = found.ok ? (labels.get(found.data.id) as string) : NO_ACCOUNT_PREFIX + found.issues[0].message;
        if (found.ok) this.accountsOfRunningImport.set(label, found.data);
        return [...cells, label];
      }),
    ];
    const fileAccountColumnAsName = Object.fromEntries(
      header.map((h, i) => [h, keys[i] === 'account' ? 'account_name' : keys[i]]),
    );
    try {
      const result = super.importRows(withAccount, {
        ...opts,
        columns: { ...fileAccountColumnAsName, [IMPORT_ACCOUNT_HEADER]: 'account_id' },
      });
      const drop = (table: string[][]) => table.map((row) => row.filter((_, i) => i !== header.length));
      return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
    } finally {
      this.accountsOfRunningImport = new Map();
    }
  }

  protected override sameRecord(imported: TInsert, stored: TRow): boolean {
    const accountId = (imported as { account_id?: number | null }).account_id;
    return accountId == null || accountId === stored.account_id;
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!this.accountColumns.includes(column as AccountColumn)) return super.formatField(column);
    return accountColumnFormatter(column as AccountColumn, this.accounts);
  }
}
