import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  AccountStatus,
  AccountType,
  balances,
  FilterOptions,
  InstitutionKind,
  Origin,
  ReadRepository,
  Repository,
  SortSpec,
} from '@db';
import { capitalize, ConvertedService, convertibleFields, descriptionField } from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  ImportOptions,
  ImportResult,
  Issue,
  ListSummary,
  Result,
  ServiceDescription,
  TableSelection,
  UpdateResult,
} from './core';
import { accountIdField } from './accounts';
import type { AccountChoice, AccountDto, AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], accounts: AccountService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    account_id: accountIdField('account_id', accounts),
    description: descriptionField(),
  }) as const satisfies FieldsOf<BalanceDto>;

type Fields = ReturnType<typeof fields>;

/** Columns `export` accepts, in table order; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'institution',
  'account',
  'account_type',
  'last_four',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as const;

/** Columns of an import or export file that name the account of a balance, each with what it holds. */
const ACCOUNT_COLUMNS = {
  institution: (account: AccountChoice) => account.institution_name,
  account: (account: AccountChoice) => account.name,
  account_type: (account: AccountChoice) => capitalize(account.type),
  last_four: (account: AccountChoice) => account.last_four ?? '',
} as const;

/** Header of the column an import adds to its file: the label of the account of each row, or why it has none. */
const ACCOUNT_CELL = '\u0000account';

/** Starts the added cell of a row whose account was not found; the reason follows. */
const NO_ACCOUNT = '\u0000no-account:';

/** Under the account of an edited balance in another currency: the currency to set with that account. */
const currencyToSet = (currency: string): Issue => ({
  field: 'account_id',
  message: `${currency} Original Currency must be set`,
});

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** An id list no row matches. */
const NO_IDS = [-1];

export type BalanceDto = InferSelectModel<typeof balances>;
export type BalanceInsert = InferInsertModel<typeof balances>;
export type BalanceField = keyof BalanceDto;
/** The account of a balance and its institution, which listed rows carry. */
export type BalanceAccountColumns = {
  institution_id?: number;
  institution_name?: string;
  institution_kind?: InstitutionKind;
  account_name?: string;
  account_type?: AccountType;
  last_four?: string | null;
  account_currency?: string | null;
  account_status?: AccountStatus;
};
export type BalanceListRow = BalanceDto & ConvertedColumns & BalanceAccountColumns;

/** Filters of balances by the account they belong to. */
export type BalanceAccountFilter = { institution_id?: number[]; account_type?: AccountType[] };

type BalanceList = ConvertedService<BalanceDto, BalanceInsert, Fields>['list'];
/** What `BalanceService.list` takes: filters, sort, pagination, and the currency to convert into. */
export type BalanceListOptions = NonNullable<Parameters<BalanceList>[0]> & BalanceAccountFilter;
/** Why a balance is not on a crypto account. */
const CRYPTO_ACCOUNT: Issue = { field: 'account_id', message: 'Balances are not kept for crypto accounts' };

/** What `BalanceService.list` returns: rows with their account and its institution. */
export type BalanceListResult = ReturnType<BalanceList> & { items: BalanceAccountColumns[] };

export class BalanceService extends ConvertedService<BalanceDto, BalanceInsert, Fields> {
  protected fields: Fields;
  /** Fields that make two balances the same when importing. */
  protected duplicateKey = ['date', 'account_id', 'original_amount', 'original_currency', 'description'] as const;
  protected searchColumns: BalanceField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return ['date', 'account_id', 'original_currency', 'description'];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS];
  }
  protected defaultSort: SortSpec<BalanceDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  /** The accounts the rows of the running import name, by the cell `importRows` added. */
  private importAccounts = new Map<string, AccountDto>();

  constructor(
    repository: Repository<BalanceDto, BalanceInsert>,
    readRepository: ReadRepository<BalanceListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    // The core service reads the table's and the converted columns of the view, so the view is narrowed here, in
    // one place.
    super(
      repository,
      readRepository as unknown as ReadRepository<BalanceDto & ConvertedColumns>,
      convertedRepository,
      rates,
      currencies,
      now,
    );
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      this.now,
    );
  }

  /**
   * The original currencies of the balances of an account.
   * @param accountId - id of the account.
   * @returns the codes, each once.
   */
  currenciesOf(accountId: number): string[] {
    const rows = this.repository.find({ account_id: accountId });
    return [...new Set(rows.map((row) => row.original_currency))];
  }

  /**
   * The ids of the accounts of every balance, or of their institutions, as text, whatever its year or the list's
   * filters.
   * @param column - `account_id` or `institution_id`.
   * @returns the ids, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column !== 'account_id' && column !== 'institution_id') return super.options(column);
    const accountIds = this.repository.distinct(['account_id']).map((row) => row.account_id);
    if (column === 'account_id') return accountIds.map(String);
    const used = new Set(accountIds);
    const institutionIds = this.accounts
      .choices()
      .filter((account) => used.has(account.id))
      .map((account) => account.institution_id);
    return [...new Set(institutionIds)].map(String);
  }

  /**
   * What callers may send: an import file names the account by its institution, type, name, and last four digits,
   * none of them required.
   */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return {
      ...description,
      importFields: {
        required: required.filter((field) => field !== 'account'),
        optional: ['institution', 'account_type', 'account', 'last_four', ...optional],
      },
    };
  }

  /**
   * A balance of an account with a currency is in that currency. An import row whose account was not found fails
   * with the reason.
   * @param row - parsed row values; the account is an id, or in an import the cell `importRows` added.
   */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const cell = row.account_id;
    if (typeof cell === 'string' && cell.startsWith(NO_ACCOUNT))
      return [{ field: 'account_id', message: cell.slice(NO_ACCOUNT.length) }];
    const account = typeof cell === 'number' ? this.accounts.get(cell) : this.importAccounts.get(cell as string);
    // A crypto account holds crypto currencies, which have no balances: their quantity comes from the transfers.
    if (account?.type === 'crypto') return [CRYPTO_ACCOUNT];
    const issue = account && this.currencyIssue(account.currency, row.original_currency);
    return issue ? [issue] : [];
  }

  /**
   * A balance edited into a currency other than the currency of its account fails under both fields: the account
   * names the currency to set.
   */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<BalanceDto> {
    const result = super.update(id, patch);
    if (result.ok) return result;
    const accountId = typeof patch.account_id === 'number' ? patch.account_id : this.get(id)?.account_id;
    const account = accountId === undefined ? null : this.accounts.get(accountId);
    const wrong = account && this.currencyIssue(account.currency, '');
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
   * Every selected balance must be in the currency of its account after the change. A new account with a currency
   * is set together with that Original Currency.
   */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, BalanceDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const currency =
      typeof patch.original_currency === 'string' ? patch.original_currency.trim().toUpperCase() : undefined;
    const target = typeof patch.account_id === 'number' ? this.accounts.get(patch.account_id) : null;
    if (target?.type === 'crypto') return { ok: false, issues: [CRYPTO_ACCOUNT] };
    if (target?.currency) {
      const wrong = currency === undefined ? undefined : this.currencyIssue(target.currency, currency);
      if (currency === undefined || wrong)
        return { ok: false, issues: [currencyToSet(target.currency), ...(wrong ? [wrong] : [])] };
    } else if (patch.account_id !== undefined || patch.original_currency !== undefined) {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      for (const row of selected) {
        const account = target ?? this.accounts.get(row.account_id);
        const issue = account && this.currencyIssue(account.currency, currency ?? row.original_currency);
        if (issue) return { ok: false, issues: [issue] };
      }
    }
    return super.batchUpdate(selection, patch);
  }

  /**
   * Why a balance cannot be in a currency: its account has another one.
   * @param accountCurrency - the currency of the account; none for a multi-currency account.
   * @param currency - the original currency of the balance.
   */
  private currencyIssue(accountCurrency: string | null, currency: unknown): Issue | undefined {
    if (!accountCurrency || typeof currency !== 'string' || currency === accountCurrency) return undefined;
    return { field: 'original_currency', message: `${accountCurrency} Account is selected` };
  }

  /**
   * An import file names the account of a row by its institution, type, name, and last four digits. The row gets
   * the stored account they name; a row that names none, or several, fails. Nothing is added.
   */
  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    // With a mapping, a column it leaves out is not read.
    const keys = header.map((h) => (columns ? (columns[h] ?? '') : h));
    const cell = (row: string[], key: keyof typeof ACCOUNT_COLUMNS) => row[keys.indexOf(key)] ?? '';
    const labels = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    this.importAccounts = new Map();
    // A file names an account on many rows: each account it names is looked up once.
    const lookups = new Map<string, ReturnType<AccountService['lookup']>>();
    const withAccount = [
      [...header, ACCOUNT_CELL],
      ...rows.map((row) => {
        const criteria = {
          institution: cell(row, 'institution'),
          type: cell(row, 'account_type'),
          name: cell(row, 'account'),
          last_four: cell(row, 'last_four'),
        };
        const key = JSON.stringify(criteria);
        const found = lookups.get(key) ?? this.accounts.lookup(criteria);
        lookups.set(key, found);
        const label = found.ok ? (labels.get(found.data.id) as string) : NO_ACCOUNT + found.issues[0].message;
        if (found.ok) this.importAccounts.set(label, found.data);
        return [...header.map((_, i) => row[i] ?? ''), label];
      }),
    ];
    // The file's own account column holds only the name; the account of a row is the added column.
    const mapped = Object.fromEntries(header.map((h, i) => [h, keys[i] === 'account' ? 'account_name' : keys[i]]));
    const result = super.importRows(withAccount, { ...opts, columns: { ...mapped, [ACCOUNT_CELL]: 'account_id' } });
    this.importAccounts = new Map();
    const drop = (table: string[][]) => table.map((row) => row.filter((_, i) => i !== header.length));
    return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
  }

  /** The columns of an export file that name the account of a balance. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!(column in ACCOUNT_COLUMNS)) return super.formatField(column);
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const read = ACCOUNT_COLUMNS[column as keyof typeof ACCOUNT_COLUMNS];
    return (row) => {
      const account = byId.get(row.account_id as number);
      return account ? read(account) : '';
    };
  }

  /**
   * The institution and account type filters limit balances to the accounts they match; search also finds a balance
   * by the name of its institution, the name of its account, and its last four digits.
   * @param filter - service filter DTO.
   */
  protected override toRepoFilter(filter: FilterDtoOf<Fields> & BalanceAccountFilter) {
    const options = super.toRepoFilter(filter);
    const { institution_id: institutionIds, account_type: types } = filter ?? {};
    const oneOf = [...(options.oneOf ?? [])];
    if (institutionIds?.length || types?.length) {
      const ids = this.accounts.idsMatching({ institutionIds, types });
      oneOf.push({ column: 'account_id', values: ids.length > 0 ? ids : NO_IDS });
    }
    const filtered = { ...options, oneOf: oneOf.length > 0 ? oneOf : undefined };
    if (!options.search) return filtered;
    const accountIds = this.accounts.idsMatching({ term: options.search.term });
    if (accountIds.length === 0) return filtered;
    return {
      ...filtered,
      search: { ...options.search, orOneOf: [{ column: 'account_id' as const, values: accountIds }] },
    };
  }

  /** Sorting by account orders balances by institution name, then account name, then last four digits. */
  protected override toRepoSort(sortBy?: keyof BalanceDto, sortOrder?: 'asc' | 'desc'): SortSpec<BalanceDto>[] {
    const sort = super.toRepoSort(sortBy, sortOrder);
    if (!sort.some((spec) => spec.column === 'account_id')) return sort;
    const rank = this.accounts.rank();
    return sort.map((spec) => (spec.column === 'account_id' ? { ...spec, rank } : spec));
  }

  /** Lists balances; each row also has its account and the institution of that account. */
  override list(options: BalanceListOptions = {}): BalanceListResult {
    const result = super.list(options);
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const items = result.items.map((row) => {
      const account = byId.get(row.account_id);
      if (!account) return row;
      return {
        ...row,
        institution_id: account.institution_id,
        institution_name: account.institution_name,
        institution_kind: account.institution_kind,
        account_name: account.name,
        account_type: account.type,
        last_four: account.last_four,
        account_currency: account.currency,
        account_status: account.status,
      };
    });
    return { ...result, items };
  }

  /**
   * The total of Balances, by account: an account and an original currency. The period ends on the last day of
   * the date range and starts on January 1 of that year; with no date range it is the latest year of the matching
   * balances. Of every account with a balance in the period, all balances of its latest date in it count.
   * @param filter - repository filter of the list view, with the chosen currency.
   * @returns the sum of the counted amounts, the accounts with an amount that could not be converted, and the number
   * of accounts.
   */
  protected override summary(filter: FilterOptions<BalanceDto & ConvertedColumns>): ListSummary {
    const dateRange = filter.ranges?.find((range) => range.column === 'date');
    const end = (dateRange?.lte ?? dateRange?.gte) as string | undefined;
    const others = (filter.ranges ?? []).filter((range) => range !== dateRange);
    const rows = this.readRepository.export({
      selection: { ...filter, ranges: end ? [...others, { column: 'date', lte: end }] : others },
      sort: [{ column: 'date', order: 'desc' }],
    });
    const start = rows.length > 0 ? `${(end ?? rows[0].date).slice(0, 4)}-01-01` : '';
    const latest = new Map<string, string>();
    const counted = new Map<string, { amount: number; unconverted: boolean }>();
    for (const row of rows) {
      if (row.date < start) break;
      const account = `${row.account_id}|${row.original_currency}`;
      const date = latest.get(account) ?? row.date;
      if (row.date !== date) continue;
      latest.set(account, date);
      const total = counted.get(account) ?? { amount: 0, unconverted: false };
      counted.set(account, {
        amount: total.amount + (row.amount ?? 0),
        unconverted: total.unconverted || row.amount === null,
      });
    }
    const accounts = [...counted.values()];
    return {
      totalAmount: accounts.reduce((sum, account) => sum + account.amount, 0),
      currency: String(filter.filter?.currency),
      unconverted: accounts.filter((account) => account.unconverted).length,
      count: accounts.length,
    };
  }
}
