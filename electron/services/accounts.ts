import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { accounts, InstitutionKind, Origin, Relation, Repository, SortSpec } from '@db';
import { accountStatuses } from '@db';
import {
  CurrencyCodeField,
  EnumField,
  errorDuplicate,
  Field,
  ForeignIdField,
  guessDateFormat,
  guessNumberFormat,
  ImportService,
  inTransaction,
  StringField,
} from './core';
import type {
  BatchDeleteResult,
  CreateInputOf,
  DuplicatePolicy,
  FieldsOf,
  FilterDtoOf,
  ForeignIdSource,
  Formats,
  ImportOptions,
  ImportResult,
  Issue,
  Result,
  ServiceDescription,
  TableSelection,
  Transact,
  UpdateResult,
  WriteCounts,
} from './core';
import {
  AccountStartBalances,
  errorStartAmountRequired,
  errorStartBalanceCurrency,
  errorStartBalancesInOtherCurrencies,
  errorStartCurrencyRequired,
  errorStartDateRequired,
  sameStartBalance,
  START_COLUMNS,
} from './account-start-balances';
import type {
  AccountStartBalanceDto,
  AccountStartBalanceInsert,
  StartBalance,
  StartColumn,
} from './account-start-balances';
import { CASH_INSTITUTION_ID, institutionIdField } from './institutions';
import type { InstitutionDto, InstitutionService } from './institutions';
import type { CurrencyService } from './currencies';

export const MULTI_CURRENCY = 'Multi-currency';

export function lastFourOf(text: string): string {
  const compact = text.replace(/\s/g, '');
  return /\d{4}$/.test(compact) ? compact.slice(-4) : compact;
}

export function numberKey(value: string): string {
  return value.replace(/\s/g, '').toLowerCase().split('/')[0];
}

export function shownNumber(account: Pick<AccountDto, 'account_number' | 'iban'>): string {
  const compact = (value: string) => value.replace(/\s/g, '');
  const [number, head] = account.account_number
    ? [compact(account.account_number).split('/')[0], 2]
    : [compact(account.iban ?? ''), 4];
  return number.length <= 6 ? number : `${number.slice(0, head)}••••${number.slice(-4)}`;
}

export const errorAccountNumberUsed = (value: string, account: string) =>
  `Account number "${value}" is used by account "${account}"`;
export const errorIbanUsed = (value: string, account: string) => `IBAN "${value}" is used by account "${account}"`;
export const errorIban = 'IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits';

const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i;

class IbanField extends Field {
  constructor() {
    const schema = z.string().refine((value) => IBAN.test(value.replace(/\s/g, '')), errorIban);
    const trim = (v: unknown) => (typeof v === 'string' ? v.trim() || undefined : (v ?? undefined));
    super(z.preprocess(trim, schema), z.preprocess(trim, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

export class AccountCurrencyField extends Field {
  declare readonly filterInput: string[];
  private readonly code: CurrencyCodeField;

  constructor(name: string, currencyCodes: readonly string[]) {
    const code = new CurrencyCodeField(name, currencyCodes).optional();
    super(code.schema, code.schema);
    this.code = code;
  }

  schemaImport(formats: Formats): z.ZodType {
    const multiCurrencyAsNone = (v: unknown) =>
      typeof v === 'string' && v.trim().toLowerCase() === MULTI_CURRENCY.toLowerCase() ? undefined : v;
    return z.preprocess(multiCurrencyAsNone, this.code.schemaImport(formats));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' && value ? value : MULTI_CURRENCY;
  }

  toRepoOneOf(input: string[] | undefined): string[] | undefined {
    return this.code.toRepoOneOf(input);
  }
}

const fields = (currencyCodes: readonly string[], institutions: InstitutionService) =>
  ({
    institution_id: institutionIdField('institution_id', institutions),
    name: new StringField('name', 20),
    currency: new AccountCurrencyField('currency', currencyCodes).nullable(),
    account_number: new StringField('account_number').nullable(),
    iban: new IbanField().nullable(),
    status: new EnumField('status', accountStatuses).default('active'),
  }) as const satisfies FieldsOf<AccountDto>;

type Fields = ReturnType<typeof fields>;

export type AccountDto = InferSelectModel<typeof accounts>;
export type AccountInsert = InferInsertModel<typeof accounts>;
export type AccountField = keyof AccountDto;
export type AccountInput = Partial<CreateInputOf<Fields>> & { start_balances?: unknown };

export type AccountChoice = AccountDto & {
  institution_name: string;
  institution_kind: InstitutionKind;
  label: string;
};

export type AccountCriteria = {
  institution?: string | null;
  name?: string | null;
  number?: string | null;
};

export const ACCOUNT_LABEL = 'label';

export type LabelledAccount = AccountDto & { label: string };

export function accountIdField(name: string, accounts: AccountService) {
  return new ForeignIdField(name, accounts as ForeignIdSource<LabelledAccount>, ACCOUNT_LABEL);
}

type AccountList = ImportService<AccountDto, AccountInsert, Fields>['list'];
export type AccountListOptions = NonNullable<Parameters<AccountList>[0]>;
export type AccountInstitutionColumns = { institution_name: string; institution_kind: InstitutionKind };
export type AccountListRow = ReturnType<AccountList>['items'][number] &
  AccountInstitutionColumns & { start_balances: StartBalance[] };
export type AccountListResult = Omit<ReturnType<AccountList>, 'items'> & { items: AccountListRow[] };

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const CASH_ACCOUNT_NUMBERS = { account_number: null, iban: null };

const DUPLICATE: Result<never> = { ok: false, issues: [{ message: errorDuplicate }] };

const IN_USE = 'Accounts with related records cannot be deleted.';

export const errorCardsToCash = 'Accounts with cards cannot move to Cash';

export const errorInstitutionInUse = 'Accounts with related records cannot change the institution';

const RELATION_ORDER = [
  'balances',
  'transfers',
  'expenses',
  'incomes',
  'taxes',
  'commissions',
  'dividends',
  'transactions',
  'statement_imports',
];

type ImportState = {
  origin: Origin;
  storedByIdentity: Map<string, AccountDto>;
  newAccountCurrencyByIdentity: Map<string, string | null>;
  pendingStartBalances: { key: string; balance: StartBalance; counts: 'imported' | 'updated' | null }[];
};

type StartCells = { start_date?: string | null; start_amount?: number | null; start_currency?: string | null };

export type StatementImportsSource = {
  countOf: (accountId: number) => number;
  removeEmpty: () => void;
};

export function accountLabel(
  account: Pick<AccountDto, 'name' | 'currency' | 'account_number' | 'iban'> & { institution_name: string },
): string {
  return [account.institution_name, '-', account.name, account.currency ?? '', shownNumber(account)]
    .filter(Boolean)
    .join(' ');
}

export function accountsByNumber<A extends Pick<AccountDto, 'account_number' | 'iban'>>(
  accounts: A[],
  cell: string,
): A[] {
  const compact = (value: string) => value.replace(/\s/g, '').toLowerCase();
  const numbers = (account: A) => [account.account_number, account.iban].filter((n): n is string => !!n);
  const steps: ((number: string) => boolean)[] = [
    (number) => compact(number) === compact(cell),
    (number) => numberKey(number) === numberKey(cell),
  ];
  const digits = numberKey(cell).match(/\d{4}$/)?.[0];
  if (digits) steps.push((number) => numberKey(number).endsWith(digits));
  for (const step of steps) {
    const found = accounts.filter((account) => numbers(account).some(step));
    if (found.length > 0) return found;
  }
  return [];
}

function numberIssues(
  row: Pick<AccountDto, 'account_number' | 'iban'>,
  others: Pick<AccountDto, 'name' | 'account_number' | 'iban'>[],
): Issue[] {
  const issues: Issue[] = [];
  for (const [field, message] of [
    ['account_number', errorAccountNumberUsed],
    ['iban', errorIbanUsed],
  ] as const) {
    const value = row[field];
    if (typeof value !== 'string' || !value) continue;
    const owner = others.find((account) => account[field] && numberKey(account[field]) === numberKey(value));
    if (owner) issues.push({ field, message: message(value, owner.name) });
  }
  return issues;
}

export class AccountService extends ImportService<AccountDto, AccountInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: AccountField[] = ['name', 'account_number', 'iban'];
  protected defaultSort: SortSpec<AccountDto>[] = [
    { column: 'institution_id', order: 'asc' },
    { column: 'name', order: 'asc' },
  ];
  private readonly currencyCodes: string[];
  private readonly startBalances: AccountStartBalances;
  private transferCount?: (accountId: number) => number;
  private cardCurrencies?: (accountId: number) => (string | null)[];
  private statementImports?: StatementImportsSource;
  private readonly writtenListeners: (() => void)[] = [];
  private accountsReadByImport?: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'>[];
  private importState?: ImportState;
  private exportsStartBalances = false;

  constructor(
    repository: Repository<AccountDto, AccountInsert>,
    startBalanceRepository: Repository<AccountStartBalanceDto, AccountStartBalanceInsert>,
    private readonly institutions: InstitutionService,
    currencies: CurrencyService,
    private readonly transact: Transact,
    now?: () => Date,
  ) {
    super(repository, now);
    this.currencyCodes = currencies.list({ size: ALL_ROWS }).items.map((c) => c.code);
    this.startBalances = new AccountStartBalances(startBalanceRepository, this.currencyCodes);
    this.fields = fields(this.currencyCodes, institutions);
  }

  override list(options: AccountListOptions = {}): AccountListResult {
    const result = super.list(options);
    const startBalances = this.startBalances.all();
    return {
      ...result,
      items: this.withInstitution(result.items).map((row) => ({ ...row, start_balances: startBalances(row.id) })),
    };
  }

  override create(input: AccountInput): Result<AccountDto> {
    const { start_balances: rows, ...fields } = input;
    return this.withStartBalances(rows, fields.currency, null, () => super.create(fields));
  }

  private withStartBalances(
    rows: unknown,
    currency: unknown,
    stored: string | null,
    write: () => Result<AccountDto>,
  ): Result<AccountDto> {
    if (rows === undefined) return write();
    return inTransaction(this.transact, () => {
      const written = write();
      const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
      const askedCurrency = this.currencyCodes.includes(code) ? code : currency === undefined ? stored : null;
      const currencyOfStartBalances = written.ok ? written.data.currency : askedCurrency;
      const parsed = this.startBalances.parse(rows, currencyOfStartBalances);
      if (!written.ok || !parsed.ok)
        return { ok: false, issues: [...(written.ok ? [] : written.issues), ...(parsed.ok ? [] : parsed.issues)] };
      this.startBalances.replace(written.data.id, parsed.data, 'manual');
      return written;
    });
  }

  protected override referencedMessage(): string {
    return IN_USE;
  }

  override batchDelete(
    selection: TableSelection<FilterDtoOf<Fields>, AccountDto>,
  ): Result<BatchDeleteResult<AccountDto & AccountInstitutionColumns>> {
    const result = super.batchDelete(selection);
    if (!result.ok) return result;
    const rows = this.withInstitution(result.data.errors.map(({ row }) => row));
    return {
      ok: true,
      data: { ...result.data, errors: result.data.errors.map(({ message }, i) => ({ row: rows[i], message })) },
    };
  }

  private withInstitution<R extends { institution_id: number }>(rows: R[]): (R & AccountInstitutionColumns)[] {
    const byId = new Map(this.institutions.choices().map((institution) => [institution.id, institution]));
    return rows.map((row) => {
      const institution = byId.get(row.institution_id) as InstitutionDto;
      return { ...row, institution_name: institution.name, institution_kind: institution.kind };
    });
  }

  setTransfersSource(countOf: (accountId: number) => number): void {
    this.transferCount = countOf;
  }

  setCardsSource(currenciesOf: (accountId: number) => (string | null)[]): void {
    this.cardCurrencies = currenciesOf;
  }

  setStatementImportsSource(source: StatementImportsSource): void {
    this.statementImports = source;
  }

  protected override afterDelete(rows: AccountDto[]): void {
    void rows;
    this.statementImports?.removeEmpty();
  }

  override relations(id: number): Relation[] {
    const place = (table: string) => (RELATION_ORDER.indexOf(table) + 1 || RELATION_ORDER.length + 1) - 1;
    const imports = this.statementImports?.countOf(id) ?? 0;
    return [
      ...super.relations(id),
      ...(imports > 0 ? [{ table: 'statement_imports', count: imports, currencies: [] }] : []),
    ]
      .map((relation) =>
        relation.table === 'transfer_sides'
          ? { ...relation, table: 'transfers', count: this.transferCount?.(id) ?? relation.count }
          : relation,
      )
      .sort((a, b) => place(a.table) - place(b.table) || a.table.localeCompare(b.table));
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const institutionId =
      typeof row.institution_id === 'string'
        ? this.institutionByNameOrBrokerCode(row.institution_id)?.id
        : row.institution_id;
    const { issues, account } = this.numberRowIssues(row, institutionId);
    if (this.importState && typeof institutionId === 'number')
      issues.push(...this.startRowIssues(row, institutionId, { addsNewAccount: issues.length === 0 }));
    const rowWillBeWritten = issues.length === 0;
    if (account && rowWillBeWritten) this.accountsReadByImport?.push(account);
    return issues;
  }

  private startRowIssues(
    row: Record<string, unknown>,
    institutionId: number,
    { addsNewAccount }: { addsNewAccount: boolean },
  ): Issue[] {
    const state = this.importState as ImportState;
    const key = this.identityKey({
      institution_id: institutionId,
      name: String(row.name),
      ...(institutionId === CASH_INSTITUTION_ID
        ? CASH_ACCOUNT_NUMBERS
        : {
            account_number: (row.account_number as string | null | undefined) || null,
            iban: (row.iban as string | null | undefined) || null,
          }),
    });
    const stored = state.storedByIdentity.get(key);
    const accountCurrency = stored
      ? stored.currency
      : state.newAccountCurrencyByIdentity.has(key)
        ? (state.newAccountCurrencyByIdentity.get(key) as string | null)
        : ((row.currency as string | null | undefined) ?? null);
    const { start_date: date, start_amount: amount, start_currency: currency } = row as StartCells;
    const issues: Issue[] = [];
    if (date != null || amount != null || currency != null) {
      if (date == null) issues.push({ field: 'start_date', message: errorStartDateRequired });
      if (amount == null) issues.push({ field: 'start_amount', message: errorStartAmountRequired });
      if (issues.length === 0 && !currency && !accountCurrency)
        issues.push({ field: 'start_currency', message: errorStartCurrencyRequired });
      if (currency && accountCurrency && currency !== accountCurrency)
        issues.push({ field: 'start_currency', message: errorStartBalanceCurrency(accountCurrency) });
    }
    if (addsNewAccount && issues.length === 0 && !stored && !state.newAccountCurrencyByIdentity.has(key))
      state.newAccountCurrencyByIdentity.set(key, accountCurrency);
    return issues;
  }

  private numberRowIssues(
    row: Record<string, unknown>,
    institutionId: unknown,
  ): { issues: Issue[]; account?: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'> } {
    const issues = super.rowIssues(row);
    if (typeof institutionId !== 'number' || institutionId === CASH_INSTITUTION_ID) return { issues };
    const accountsReadByImport = this.accountsReadByImport;
    const account = {
      institution_id: institutionId,
      name: String(row.name),
      account_number: (row.account_number as string | null | undefined) || null,
      iban: (row.iban as string | null | undefined) || null,
    };
    const key = this.identityKey(account);
    const sameAccount = (other: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'>) =>
      accountsReadByImport !== undefined && this.identityKey(other) === key;
    const others = [
      ...this.repository.find({ institution_id: institutionId }).filter((other) => other.id !== row.id),
      ...(accountsReadByImport ?? []).filter((other) => other.institution_id === institutionId),
    ].filter((other) => !sameAccount(other));
    issues.push(...numberIssues(account, others));
    return { issues, account };
  }

  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    const cells = (column: StartColumn) => {
      const index = header.findIndex((name) => (columns ? (columns[name] ?? '') : name) === column);
      return rows.map((row) => (row[index] ?? '').trim());
    };
    this.accountsReadByImport = [];
    this.importState = {
      origin: opts.origin,
      storedByIdentity: new Map(this.repository.find({}).map((account) => [this.identityKey(account), account])),
      newAccountCurrencyByIdentity: new Map(),
      pendingStartBalances: [],
    };
    try {
      return this.transact(() =>
        super.importRows(data, {
          ...opts,
          dateFormat: opts.dateFormat ?? guessDateFormat(cells('start_date'), this.today()),
          numberFormat: opts.numberFormat ?? guessNumberFormat(cells('start_amount')),
        }),
      );
    } finally {
      this.accountsReadByImport = undefined;
      this.importState = undefined;
    }
  }

  protected override importSchema(formats: Formats): z.ZodObject<z.ZodRawShape> {
    const fields = this.startBalances.fileFields;
    return super
      .importSchema(formats)
      .extend(Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.schemaImport(formats)])));
  }

  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return { ...description, importFields: { required, optional: [...optional, ...Object.keys(START_COLUMNS)] } };
  }

  override export(
    selection: TableSelection<FilterDtoOf<Fields>, AccountDto>,
    columns: (AccountField | StartColumn)[],
  ): Result<string[][]> {
    this.exportsStartBalances = columns.some((column) => column in START_COLUMNS);
    try {
      return super.export(selection, columns as AccountField[]);
    } finally {
      this.exportsStartBalances = false;
    }
  }

  protected override exportColumns(): string[] {
    return [...super.exportColumns(), ...Object.keys(START_COLUMNS)];
  }

  protected override exportRows(selection: TableSelection<FilterDtoOf<Fields>, AccountDto>): object[] {
    const rows = super.exportRows(selection) as AccountDto[];
    if (!this.exportsStartBalances) return rows;
    const startBalances = this.startBalances.all();
    return rows.flatMap((row) => {
      const balances = startBalances(row.id);
      if (balances.length === 0) return [row];
      return balances.map((balance) => ({
        ...row,
        start_date: balance.date,
        start_amount: balance.amount,
        start_currency: balance.currency,
      }));
    });
  }

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!(column in START_COLUMNS)) return super.formatField(column);
    const field = this.startBalances.fileFields[column as StartColumn];
    return (row) => field.exportFormat(row[column]);
  }

  protected override write(
    rows: AccountInsert[],
    onDuplicate: DuplicatePolicy,
  ): WriteCounts<AccountDto, AccountInsert> {
    const written = super.write(rows, onDuplicate);
    const state = this.importState;
    if (!state) return written;
    const ids = new Map(this.repository.find({}).map((account) => [this.identityKey(account), account.id]));
    for (const { key, balance } of state.pendingStartBalances) {
      const id = ids.get(key);
      if (id !== undefined) this.startBalances.set(id, balance, state.origin);
    }
    const count = (counts: 'imported' | 'updated') =>
      state.pendingStartBalances.filter((p) => p.counts === counts).length;
    return {
      ...written,
      imported: written.imported + count('imported'),
      updated: written.updated + count('updated'),
    };
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.institution_id === CASH_INSTITUTION_ID ? { ...row, ...CASH_ACCOUNT_NUMBERS } : row;
  }

  override labelsBy(key: string): Map<number, string> {
    if (key !== ACCOUNT_LABEL) return super.labelsBy(key);
    return new Map(this.choices().map((account) => [account.id, account.label]));
  }

  override matchKey(key: string, value: unknown): unknown {
    return key === ACCOUNT_LABEL ? value : super.matchKey(key, value);
  }

  lookup(criteria: AccountCriteria, role = 'account'): Result<AccountDto> {
    const fail = (message: string): Result<never> => ({ ok: false, issues: [{ field: 'account_id', message }] });
    const text = (value: string | null | undefined) => (value ?? '').trim();
    const given = { institution: text(criteria.institution), name: text(criteria.name), number: text(criteria.number) };
    const parts = Object.entries(given)
      .filter(([, value]) => value)
      .map(([part, value]) => `${part}=${value}`)
      .join(', ');
    if (!parts) return fail(`${role.charAt(0).toUpperCase()}${role.slice(1)} is required`);
    const institution = given.institution ? this.institutionByNameOrBrokerCode(given.institution) : null;
    const cashAccountFoundByName = institution?.id === CASH_INSTITUTION_ID;
    const number = cashAccountFoundByName ? '' : given.number;
    const name = given.name && this.fields.name.matchKey(given.name);
    const named = (given.institution && !institution ? [] : this.choices()).filter(
      (account) =>
        (!institution || account.institution_id === institution.id) &&
        (!name || this.fields.name.matchKey(account.name) === name),
    );
    const namedWithoutNumbers = institution && name && !number ? named.filter((account) => !shownNumber(account)) : [];
    const found = number
      ? accountsByNumber(named, number)
      : namedWithoutNumbers.length === 1
        ? namedWithoutNumbers
        : named;
    const active = found.filter((account) => account.status === 'active');
    const one = found.length === 1 ? found[0] : active.length === 1 ? active[0] : undefined;
    if (one) return { ok: true, data: one };
    return fail(found.length === 0 ? `Couldn't find the ${role} by ${parts}` : `Several ${role}s match ${parts}`);
  }

  onWritten(listener: () => void): void {
    this.writtenListeners.push(listener);
  }

  protected override afterWrite(rows: AccountDto[]): void {
    super.afterWrite(rows);
    for (const listener of this.writtenListeners) listener();
  }

  choices(): AccountChoice[] {
    const byId = new Map(this.institutions.choices().map((institution) => [institution.id, institution]));
    return this.repository
      .find({})
      .map((account) => {
        const institution = byId.get(account.institution_id) as InstitutionDto;
        return {
          ...account,
          institution_name: institution.name,
          institution_kind: institution.kind,
          label: accountLabel({ ...account, institution_name: institution.name }),
        };
      })
      .sort(
        (a, b) =>
          Number(a.status === 'closed') - Number(b.status === 'closed') ||
          Number(b.institution_id === CASH_INSTITUTION_ID) - Number(a.institution_id === CASH_INSTITUTION_ID) ||
          NAME_ORDER.compare(a.institution_name, b.institution_name) ||
          NAME_ORDER.compare(a.name, b.name) ||
          shownNumber(a).localeCompare(shownNumber(b)),
      );
  }

  rank(): number[] {
    return this.choices()
      .sort(
        (a, b) =>
          NAME_ORDER.compare(a.institution_name, b.institution_name) ||
          NAME_ORDER.compare(a.name, b.name) ||
          shownNumber(a).localeCompare(shownNumber(b)),
      )
      .map((account) => account.id);
  }

  idsMatching(match: { institutionIds?: number[]; term?: string }): number[] {
    const term = match.term?.trim().toLowerCase();
    return this.choices()
      .filter((account) => !match.institutionIds?.length || match.institutionIds.includes(account.institution_id))
      .filter(
        (account) =>
          !term ||
          [account.institution_name, account.name, account.account_number ?? '', account.iban ?? ''].some((text) =>
            text.toLowerCase().includes(term),
          ),
      )
      .map((account) => account.id);
  }

  override update(id: number, input: AccountInput): Result<AccountDto> {
    const { start_balances: rows, ...patch } = input;
    const stored = this.get(id);
    if (!stored) return super.update(id, patch);
    return this.withStartBalances(rows, patch.currency, stored.currency, () => {
      const kept =
        this.currencyIssue(stored, patch.currency, rows === undefined) ??
        this.institutionIssue(stored, patch.institution_id);
      if (kept) return { ok: false, issues: [kept] };
      const institutionId = typeof patch.institution_id === 'number' ? patch.institution_id : stored.institution_id;
      if (institutionId !== CASH_INSTITUTION_ID) return super.update(id, patch);
      return super.update(id, { ...patch, account_number: '', iban: '' });
    });
  }

  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, AccountDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
    for (const account of selected) {
      const kept = this.currencyIssue(account, patch.currency) ?? this.institutionIssue(account, patch.institution_id);
      if (kept) return { ok: false, issues: [kept] };
    }
    const institutionId = typeof patch.institution_id === 'number' ? patch.institution_id : undefined;
    const name = typeof patch.name === 'string' && patch.name.trim() ? patch.name : undefined;
    if (institutionId !== undefined || name !== undefined) {
      const ids = new Set(selected.map((account) => account.id));
      const keys = new Set(
        this.repository
          .find({})
          .filter((account) => !ids.has(account.id))
          .map((account) => this.identityKey(account)),
      );
      for (const account of selected) {
        const institution_id = institutionId ?? account.institution_id;
        const numbers = institution_id === CASH_INSTITUTION_ID ? CASH_ACCOUNT_NUMBERS : account;
        const key = this.identityKey({ ...numbers, institution_id, name: name ?? account.name });
        if (keys.has(key)) return DUPLICATE;
        keys.add(key);
      }
    }
    if (institutionId !== undefined && institutionId !== CASH_INSTITUTION_ID) {
      const ids = new Set(selected.map((account) => account.id));
      const others = this.repository.find({ institution_id: institutionId }).filter((account) => !ids.has(account.id));
      for (const account of selected) {
        const issues = numberIssues(account, others);
        if (issues.length > 0) return { ok: false, issues };
        others.push(account);
      }
    }
    const result = super.batchUpdate(selection, patch);
    const cash = this.repository
      .find({ institution_id: CASH_INSTITUTION_ID })
      .filter((account) => account.account_number !== null || account.iban !== null);
    if (cash.length > 0)
      this.repository.update(
        cash.map((account) => account.id),
        CASH_ACCOUNT_NUMBERS,
      );
    return result;
  }

  protected override splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const stored = this.repository.find({});
    const current = stored.find((account) => account.id === id);
    const takenKeys = new Set(
      stored.filter((account) => account.id !== id).map((account) => this.identityKey(account)),
    );
    const fresh: Record<string, unknown>[] = [];
    const taken: Record<string, unknown>[] = [];
    for (const row of rows) {
      const key = this.identityKey({ ...current, ...row } as AccountDto);
      if (takenKeys.has(key)) taken.push(row);
      else {
        takenKeys.add(key);
        fresh.push(row);
      }
    }
    return { fresh, taken: this.takenBringingNothingNew(rows, taken) };
  }

  private takenBringingNothingNew(rows: Record<string, unknown>[], taken: Record<string, unknown>[]) {
    const state = this.importState;
    if (!state) return taken;
    const duplicates = new Set(taken);
    const startBalancesSoFar = new Map<string, Map<string, Omit<StartBalance, 'currency'>>>();
    const startBalances = this.startBalances.all();
    const balancesOf = (key: string) => {
      if (!startBalancesSoFar.has(key)) {
        const stored = state.storedByIdentity.get(key);
        startBalancesSoFar.set(
          key,
          new Map((stored ? startBalances(stored.id) : []).map((balance) => [balance.currency, balance])),
        );
      }
      return startBalancesSoFar.get(key) as Map<string, Omit<StartBalance, 'currency'>>;
    };
    for (const row of rows) {
      const { start_date: date, start_amount: amount, start_currency } = row as StartCells;
      if (date == null || amount == null) continue;
      const key = this.identityKey(row as AccountDto);
      const stored = state.storedByIdentity.get(key);
      const currency = start_currency ?? (stored ? stored.currency : state.newAccountCurrencyByIdentity.get(key));
      if (!currency) continue;
      const before = balancesOf(key).get(currency);
      if (before && sameStartBalance(before, { date, amount })) continue;
      balancesOf(key).set(currency, { date, amount });
      const counts = !duplicates.has(row) ? null : before === undefined ? 'imported' : 'updated';
      state.pendingStartBalances.push({ key, balance: { currency, amount, date }, counts });
      duplicates.delete(row);
    }
    return taken.filter((row) => duplicates.has(row));
  }

  protected override toRepoFilter(filter: FilterDtoOf<Fields>) {
    const options = super.toRepoFilter(filter);
    if (!options.search) return options;
    const institutionIds = this.institutions.idsMatching(options.search.term);
    if (institutionIds.length === 0) return options;
    return {
      ...options,
      search: { ...options.search, orOneOf: [{ column: 'institution_id' as const, values: institutionIds }] },
    };
  }

  protected override toRepoSort(sortBy?: keyof AccountDto, sortOrder?: 'asc' | 'desc'): SortSpec<AccountDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'institution_id', 'name');
  }

  protected override get batchFields(): string[] {
    return ['institution_id', 'name', 'currency', 'status'];
  }

  private identityKey(row: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'>): string {
    return JSON.stringify([row.institution_id, this.fields.name.matchKey(row.name), shownNumber(row)]);
  }

  private institutionByNameOrBrokerCode(text: string): InstitutionDto | null {
    const all = this.institutions.choices();
    const name = this.institutions.matchKey('name', text);
    const code = this.institutions.matchKey('code', text);
    return (
      all.find((institution) => this.institutions.matchKey('name', institution.name) === name) ??
      all.find((institution) => institution.code && this.institutions.matchKey('code', institution.code) === code) ??
      null
    );
  }

  private institutionIssue(account: AccountDto, institutionId: unknown): Issue | undefined {
    if (typeof institutionId !== 'number' || institutionId === account.institution_id) return undefined;
    if (institutionId === CASH_INSTITUTION_ID && (this.cardCurrencies?.(account.id).length ?? 0) > 0)
      return { field: 'institution_id', message: errorCardsToCash };
    if (this.relations(account.id).length === 0) return undefined;
    return { field: 'institution_id', message: errorInstitutionInUse };
  }

  private currencyIssue(account: AccountDto, currency: unknown, storedStartBalancesCount = true): Issue | undefined {
    const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
    if (!this.currencyCodes.includes(code)) return undefined;
    const used = this.relations(account.id).flatMap((relation) => relation.currencies);
    if (used.some((currency) => currency !== code))
      return { field: 'currency', message: 'Account has records in other currencies' };
    if ((this.cardCurrencies?.(account.id) ?? []).some((currency) => currency !== code))
      return { field: 'currency', message: 'Account has cards in other currencies' };
    if (storedStartBalancesCount && this.startBalances.of(account.id).some((balance) => balance.currency !== code))
      return { field: 'currency', message: errorStartBalancesInOtherCurrencies };
    return undefined;
  }
}
