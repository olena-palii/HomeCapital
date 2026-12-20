import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { balances, Origin, ReadRepository, Repository, SortSpec } from '@db';
import { ConvertedService, convertibleFields, descriptionField, SignedNumberField } from './core';
import type {
  AmountRangeFilter,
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
  Result,
  ServiceDescription,
  TableSelection,
  UpdateResult,
} from './core';
import { accountIdField } from './accounts';
import { ACCOUNT_COLUMNS, accountCurrencyIssue, currencyToSet, withAccountColumns } from './record-accounts';
import type { RecordAccountColumns } from './record-accounts';
import type { AccountDto, AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { RateService } from './rates';

const fields = (currencyCodes: readonly string[], accounts: AccountService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    original_amount: new SignedNumberField('original_amount'),
    account_id: accountIdField('account_id', accounts),
    description: descriptionField(),
  }) as const satisfies FieldsOf<BalanceDto>;

type ListOnlyFilters = { amount_range: AmountRangeFilter };

type Fields = ReturnType<typeof fields> & ListOnlyFilters;

const EXPORT_COLUMNS = [
  'date',
  'institution',
  'account',
  'account_number',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as const;

const IMPORT_ACCOUNT_HEADER = '\u0000account';

const NO_ACCOUNT_PREFIX = '\u0000no-account:';

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const MATCH_NO_ROWS = [-1];

const UNREAD_COLUMN = '';

const readsTableAndConvertedColumns = (view: ReadRepository<BalanceListRow>) =>
  view as unknown as ReadRepository<BalanceDto & ConvertedColumns>;

export type BalanceDto = InferSelectModel<typeof balances>;
export type BalanceInsert = InferInsertModel<typeof balances>;
export type BalanceField = keyof BalanceDto;
export type BalanceAccountColumns = RecordAccountColumns;
export type BalanceListRow = BalanceDto & ConvertedColumns & BalanceAccountColumns;

export type BalanceAccountFilter = { institution_id?: number[] };

type BalanceList = ConvertedService<BalanceDto, BalanceInsert, Fields>['list'];
export type BalanceListOptions = NonNullable<Parameters<BalanceList>[0]> & BalanceAccountFilter;

export type BalanceListResult = ReturnType<BalanceList> & { items: BalanceAccountColumns[] };

export class BalanceService extends ConvertedService<BalanceDto, BalanceInsert, Fields> {
  protected fields: Fields;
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

  private accountsOfRunningImport = new Map<string, AccountDto>();

  constructor(
    repository: Repository<BalanceDto, BalanceInsert>,
    readRepository: ReadRepository<BalanceListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readsTableAndConvertedColumns(readRepository), convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      this.now,
    ) as Fields;
  }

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

  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return {
      ...description,
      importFields: {
        required: required.filter((field) => field !== 'account'),
        optional: ['institution', 'account', 'account_number', ...optional],
      },
    };
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const accountIdOrImportLabel = row.account_id;
    if (typeof accountIdOrImportLabel === 'string' && accountIdOrImportLabel.startsWith(NO_ACCOUNT_PREFIX))
      return [{ field: 'account_id', message: accountIdOrImportLabel.slice(NO_ACCOUNT_PREFIX.length) }];
    const account =
      typeof accountIdOrImportLabel === 'number'
        ? this.accounts.get(accountIdOrImportLabel)
        : this.accountsOfRunningImport.get(accountIdOrImportLabel as string);
    const issue = account && accountCurrencyIssue(account.currency, row.original_currency);
    return issue ? [issue] : [];
  }

  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<BalanceDto> {
    const result = super.update(id, patch);
    if (result.ok) return result;
    const accountId = typeof patch.account_id === 'number' ? patch.account_id : this.get(id)?.account_id;
    const account = accountId === undefined ? null : this.accounts.get(accountId);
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

  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, BalanceDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const currency =
      typeof patch.original_currency === 'string' ? patch.original_currency.trim().toUpperCase() : undefined;
    const target = typeof patch.account_id === 'number' ? this.accounts.get(patch.account_id) : null;
    if (target?.currency) {
      const wrong = currency === undefined ? undefined : accountCurrencyIssue(target.currency, currency);
      if (currency === undefined || wrong)
        return { ok: false, issues: [currencyToSet(target.currency), ...(wrong ? [wrong] : [])] };
    } else if (patch.account_id !== undefined || patch.original_currency !== undefined) {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      for (const row of selected) {
        const account = target ?? this.accounts.get(row.account_id);
        const issue = account && accountCurrencyIssue(account.currency, currency ?? row.original_currency);
        if (issue) return { ok: false, issues: [issue] };
      }
    }
    return super.batchUpdate(selection, patch);
  }

  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    const keys = header.map((h) => (columns ? (columns[h] ?? UNREAD_COLUMN) : h));
    const cell = (row: string[], key: keyof typeof ACCOUNT_COLUMNS) => row[keys.indexOf(key)] ?? '';
    const labels = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    this.accountsOfRunningImport = new Map();
    const lookupOncePerCriteria = new Map<string, ReturnType<AccountService['lookup']>>();
    const withAccount = [
      [...header, IMPORT_ACCOUNT_HEADER],
      ...rows.map((row) => {
        const criteria = {
          institution: cell(row, 'institution'),
          name: cell(row, 'account'),
          number: cell(row, 'account_number'),
        };
        const key = JSON.stringify(criteria);
        const found = lookupOncePerCriteria.get(key) ?? this.accounts.lookup(criteria);
        lookupOncePerCriteria.set(key, found);
        const label = found.ok ? (labels.get(found.data.id) as string) : NO_ACCOUNT_PREFIX + found.issues[0].message;
        if (found.ok) this.accountsOfRunningImport.set(label, found.data);
        return [...header.map((_, i) => row[i] ?? ''), label];
      }),
    ];
    const fileAccountColumnAsName = Object.fromEntries(
      header.map((h, i) => [h, keys[i] === 'account' ? 'account_name' : keys[i]]),
    );
    const result = super.importRows(withAccount, {
      ...opts,
      columns: { ...fileAccountColumnAsName, [IMPORT_ACCOUNT_HEADER]: 'account_id' },
    });
    this.accountsOfRunningImport = new Map();
    const drop = (table: string[][]) => table.map((row) => row.filter((_, i) => i !== header.length));
    return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!(column in ACCOUNT_COLUMNS)) return super.formatField(column);
    const byId = new Map(this.accounts.choices().map((account) => [account.id, account]));
    const read = ACCOUNT_COLUMNS[column as keyof typeof ACCOUNT_COLUMNS];
    return (row) => {
      const account = byId.get(row.account_id as number);
      return account ? read(account) : '';
    };
  }

  protected override toRepoFilter(filter: FilterDtoOf<Fields> & BalanceAccountFilter) {
    const options = super.toRepoFilter(filter);
    const { institution_id: institutionIds } = filter ?? {};
    const oneOf = [...(options.oneOf ?? [])];
    if (institutionIds?.length) {
      const ids = this.accounts.idsMatching({ institutionIds });
      oneOf.push({ column: 'account_id', values: ids.length > 0 ? ids : MATCH_NO_ROWS });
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

  protected override toRepoSort(sortBy?: keyof BalanceDto, sortOrder?: 'asc' | 'desc'): SortSpec<BalanceDto>[] {
    const sort = super.toRepoSort(sortBy, sortOrder);
    if (!sort.some((spec) => spec.column === 'account_id')) return sort;
    const rank = this.accounts.rank();
    return sort.map((spec) => (spec.column === 'account_id' ? { ...spec, rank } : spec));
  }

  override list(options: BalanceListOptions = {}): BalanceListResult {
    const result = super.list(options);
    const items = withAccountColumns(result.items, this.accounts);
    return { ...result, items };
  }
}
