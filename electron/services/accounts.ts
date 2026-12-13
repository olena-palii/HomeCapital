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

/** What export writes, and import reads, as the currency of an account without one. */
export const MULTI_CURRENCY = 'Multi-currency';

/**
 * The last four digits of a number as an import file writes it: a full card number or IBAN gives its last four
 * characters when they are digits, spaces aside.
 * @example
 * lastFourOf('5375 4141 0000 2234'); // => '2234'
 * lastFourOf('UA213223130000026007233566001'); // => '6001'
 * @param text - the cell of the file.
 * @returns the last four digits, or the text without spaces when it does not end in four digits.
 */
export function lastFourOf(text: string): string {
  const compact = text.replace(/\s/g, '');
  return /\d{4}$/.test(compact) ? compact.slice(-4) : compact;
}

/**
 * A number as numbers of accounts are compared: without spaces, ignoring case, and without the part after `/`.
 * @example
 * numberKey('4711223344/2010'); // => '4711223344'
 * numberKey('UA44 1234 5600'); // => 'ua4412345600'
 */
export function numberKey(value: string): string {
  return value.replace(/\s/g, '').toLowerCase().split('/')[0];
}

/**
 * The number an account is shown by: the account number, without spaces and the part after `/`, shortened to its
 * first 2 characters, `••••`, and its last 4 characters; else the IBAN, without spaces, shortened to its first 4
 * characters, `••••`, and its last 4. A number of 6 characters or fewer is shown whole.
 * @example
 * shownNumber({ account_number: '4711223344/2010', iban: null }); // => '47••••3344'
 * shownNumber({ account_number: null, iban: 'UA44 1234 5600 0000 0012 3456 0005' }); // => 'UA44••••0005'
 * shownNumber({ account_number: null, iban: null }); // => ''
 */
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

/** An IBAN without spaces, ignoring case: 2 letters, 2 digits, and 11 to 30 letters or digits. */
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i;

/** The IBAN of an account: optional, kept as typed without the spaces around it. Its checksum is not checked. */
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

/**
 * Currency of an account: a supported code, or none for a multi-currency account. Export writes `MULTI_CURRENCY`
 * for none; import reads a blank cell or that text, ignoring case, as none.
 */
export class AccountCurrencyField extends Field {
  /** Type-only: value accepted by the filter DTO under this field's key. */
  declare readonly filterInput: string[];
  private readonly code: CurrencyCodeField;

  /**
   * @param name - field name used in error messages.
   * @param currencyCodes - supported currency codes.
   */
  constructor(name: string, currencyCodes: readonly string[]) {
    const code = new CurrencyCodeField(name, currencyCodes).optional();
    super(code.schema, code.schema);
    this.code = code;
  }

  schemaImport(formats: Formats): z.ZodType {
    const none = (v: unknown) =>
      typeof v === 'string' && v.trim().toLowerCase() === MULTI_CURRENCY.toLowerCase() ? undefined : v;
    return z.preprocess(none, this.code.schemaImport(formats));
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
/** What `create` and `update` take: the fields of an account, and its start balances, which replace the stored ones. */
export type AccountInput = Partial<CreateInputOf<Fields>> & { start_balances?: unknown };

/** An account as the account fields of the records offer it. */
export type AccountChoice = AccountDto & {
  institution_name: string;
  institution_kind: InstitutionKind;
  /** The account as export and messages name it: `Fio - Main CZK 47••••3344`. */
  label: string;
};

/** What a file row says about an account; every part is optional, and a blank part is not given. */
export type AccountCriteria = {
  /** The name of an institution, or the code of a broker. */
  institution?: string | null;
  name?: string | null;
  /** An account number or an IBAN, whole or its last four digits. */
  number?: string | null;
};

/** Key under which accounts give the label records show and import. */
export const ACCOUNT_LABEL = 'label';

/** An account with its label, as a field of the records that point at it reads it. */
export type LabelledAccount = AccountDto & { label: string };

/**
 * The field of a record that points at an account: an id, named in lists and export by the label of the account.
 * @param name - field name used in error messages.
 * @param accounts - the accounts.
 */
export function accountIdField(name: string, accounts: AccountService) {
  return new ForeignIdField(name, accounts as ForeignIdSource<LabelledAccount>, ACCOUNT_LABEL);
}

type AccountList = ImportService<AccountDto, AccountInsert, Fields>['list'];
/** What `AccountService.list` takes: filters, sort, and pagination. */
export type AccountListOptions = NonNullable<Parameters<AccountList>[0]>;
/** What `AccountService.list` returns: rows with the name and kind of their institution. */
/** The name and kind of the institution of an account, which listed and reported accounts carry. */
export type AccountInstitutionColumns = { institution_name: string; institution_kind: InstitutionKind };
/** A listed account: with the name and kind of its institution, and its start balances by currency. */
export type AccountListRow = ReturnType<AccountList>['items'][number] &
  AccountInstitutionColumns & { start_balances: StartBalance[] };
export type AccountListResult = Omit<ReturnType<AccountList>, 'items'> & { items: AccountListRow[] };

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Order of institution and account names: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** The numbers of an account of Cash. */
const NO_NUMBERS = { account_number: null, iban: null };

const DUPLICATE: Result<never> = { ok: false, issues: [{ message: errorDuplicate }] };

const IN_USE = 'Accounts with related records cannot be deleted.';

/** Why an account with cards stays out of Cash. */
export const errorCardsToCash = 'Accounts with cards cannot move to Cash';

/** Why an account that records point at stays with its institution. */
export const errorInstitutionInUse = 'Accounts with related records cannot change the institution';

/** The tables that point at an account, in the order its related records are listed. */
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

/** What an import knows while it runs. */
type ImportState = {
  origin: Origin;
  /** The stored accounts by what makes an account the same as another. */
  stored: Map<string, AccountDto>;
  /** The currency of each new account of the file, by the same key, as its first row gives it. */
  added: Map<string, string | null>;
  /** The start balances the rows bring, kept until the accounts of the file are written. */
  pending: { key: string; balance: StartBalance; counts: 'imported' | 'updated' | null }[];
};

/** The start balance of a row of a file, as its columns give it; a blank cell is none. */
type StartCells = { start_date?: string | null; start_amount?: number | null; start_currency?: string | null };

/** What accounts ask of the statement imports, which register themselves. */
export type StatementImportsSource = {
  /** The number of imports with a statement of the account. */
  countOf: (accountId: number) => number;
  /** Deletes the imports left without statements. */
  removeEmpty: () => void;
};

/**
 * An account as every list, file, and message names it: institution, hyphen, name, currency, shown number.
 * @example
 * accountLabel({ institution_name: 'Fio', name: 'Main', currency: 'CZK', account_number: '4711223344/2010', iban: null });
 * // => 'Fio - Main CZK 47••••3344'
 */
export function accountLabel(
  account: Pick<AccountDto, 'name' | 'currency' | 'account_number' | 'iban'> & { institution_name: string },
): string {
  return [account.institution_name, '-', account.name, account.currency ?? '', shownNumber(account)]
    .filter(Boolean)
    .join(' ');
}

/**
 * The accounts a number of a statement or a file names, against their account number and IBAN: the same number
 * (without spaces, ignoring case); else the same number key; else the accounts whose number key ends with the last
 * four digits of the cell's key.
 * @param accounts - the accounts to look among.
 * @param cell - the number as the row writes it.
 * @returns the accounts of the first step that finds any; none when no step does.
 */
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

/**
 * The numbers of an account that another account of the list has, by their number keys; an account number and an
 * IBAN are not compared with each other.
 * @param row - the numbers of the account.
 * @param others - the other accounts of its institution.
 * @returns an issue for each number used.
 */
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

/**
 * Accounts: where the money of one institution is held. An account of Cash has only a name, a currency, and a
 * status.
 */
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
  /** The accounts of the rows of the running import read so far; none outside an import. */
  private importing?: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'>[];
  /** What the running import knows about start balances; none outside an import. */
  private importState?: ImportState;
  /** Whether the running export writes a row per start balance. */
  private exportsStartBalances = false;

  /**
   * @param repository - storage of accounts.
   * @param startBalanceRepository - storage of their start balances.
   * @param institutions - the institutions accounts belong to.
   * @param currencies - the supported currencies.
   * @param transact - the transaction runner of the database.
   * @param now - clock of the import.
   */
  constructor(
    repository: Repository<AccountDto, AccountInsert>,
    startBalanceRepository: Repository<AccountStartBalanceDto, AccountStartBalanceInsert>,
    private readonly institutions: InstitutionService,
    currencies: CurrencyService,
    private readonly transact: Transact,
    now?: () => Date,
  ) {
    super(repository, now);
    this.currencyCodes = currencies.list({ size: ALL }).items.map((c) => c.code);
    this.startBalances = new AccountStartBalances(startBalanceRepository, this.currencyCodes);
    this.fields = fields(this.currencyCodes, institutions);
  }

  /** Lists accounts; each row also has the name and kind of its institution, and its start balances. */
  override list(options: AccountListOptions = {}): AccountListResult {
    const result = super.list(options);
    const startBalances = this.startBalances.all();
    return {
      ...result,
      items: this.withInstitution(result.items).map((row) => ({ ...row, start_balances: startBalances(row.id) })),
    };
  }

  /** Adds an account, with the start balances it is given: both are stored, or neither. */
  override create(input: AccountInput): Result<AccountDto> {
    const { start_balances: rows, ...fields } = input;
    return this.withStartBalances(rows, fields.currency, null, () => super.create(fields));
  }

  /**
   * Writes an account and replaces its start balances with the ones given, in one transaction: an issue of either
   * keeps both as they were. Without start balances, only the account is written.
   * @param rows - the start balances given; undefined when the write does not name them.
   * @param currency - the currency the write gives the account, as sent.
   * @param stored - the currency of the stored account; null for a new or a multi-currency account.
   * @param write - the write of the account.
   */
  private withStartBalances(
    rows: unknown,
    currency: unknown,
    stored: string | null,
    write: () => Result<AccountDto>,
  ): Result<AccountDto> {
    if (rows === undefined) return write();
    return inTransaction(this.transact, () => {
      const written = write();
      // A failed write still names the issues of the rows, by the currency the account was asked to have.
      const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
      const asked = this.currencyCodes.includes(code) ? code : currency === undefined ? stored : null;
      const parsed = this.startBalances.parse(rows, written.ok ? written.data.currency : asked);
      if (!written.ok || !parsed.ok)
        return { ok: false, issues: [...(written.ok ? [] : written.issues), ...(parsed.ok ? [] : parsed.issues)] };
      this.startBalances.replace(written.data.id, parsed.data, 'manual');
      return written;
    });
  }

  /** One reason for an account that records point at. */
  protected override referencedMessage(): string {
    return IN_USE;
  }

  /** Accounts that balances point at are kept and reported with the name and kind of their institution. */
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

  /**
   * Adds to accounts the name and kind of their institution.
   * @param rows - the accounts.
   */
  private withInstitution<R extends { institution_id: number }>(rows: R[]): (R & AccountInstitutionColumns)[] {
    const byId = new Map(this.institutions.choices().map((institution) => [institution.id, institution]));
    return rows.map((row) => {
      const institution = byId.get(row.institution_id) as InstitutionDto;
      return { ...row, institution_name: institution.name, institution_kind: institution.kind };
    });
  }

  /**
   * Registers the transfers, so an account counts each of them once among its related records.
   * @param countOf - the number of transfers with the account of this id on either side.
   */
  setTransfersSource(countOf: (accountId: number) => number): void {
    this.transferCount = countOf;
  }

  /**
   * Registers the cards, so an account with cards keeps their currency and stays out of Cash.
   * @param currenciesOf - the currencies of the cards of the account of this id; none for a multi-currency card.
   */
  setCardsSource(currenciesOf: (accountId: number) => (string | null)[]): void {
    this.cardCurrencies = currenciesOf;
  }

  /**
   * Registers the statement imports, so an account counts those with a statement of it among its related records,
   * and an import left without statements goes with the last of its accounts.
   * @param source - the count of the imports of an account, and the removal of imports without statements.
   */
  setStatementImportsSource(source: StatementImportsSource): void {
    this.statementImports = source;
  }

  /** Imports left without statements by the deleted accounts are deleted. */
  protected override afterDelete(rows: AccountDto[]): void {
    void rows;
    this.statementImports?.removeEmpty();
  }

  /**
   * The sides of transfers that point at an account are listed as its transfers, each transfer once; each side once
   * while the transfers are not registered. Balances come first, then transfers, then the tables of records.
   */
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

  /**
   * No other account of the institution has the number key of the account number, nor of the IBAN, of the account.
   * In an import the institution is named by its name, and the rows read before count; a row of the same account as
   * one stored, or read before (institution, name, and shown number), is left to be skipped as a duplicate.
   */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const institutionId =
      typeof row.institution_id === 'string' ? this.institutionOf(row.institution_id)?.id : row.institution_id;
    const { issues, account } = this.numberRowIssues(row, institutionId);
    if (this.importState && typeof institutionId === 'number')
      issues.push(...this.startRowIssues(row, institutionId, issues.length === 0));
    // A row that fails is not written, so its numbers stay free for the rows after it.
    if (account && issues.length === 0) this.importing?.push(account);
    return issues;
  }

  /**
   * Why the start balance of a row of a file cannot be stored: a date without an amount or the other way, no
   * currency on a multi-currency account, or another currency than the one of its account, which is the stored
   * account of the row, else the account an earlier row of the file added, else the account the row adds.
   * @param row - the row, with its start columns.
   * @param institutionId - the institution the row names.
   * @param valid - whether the row has no other issue, so it adds its account when it is new.
   */
  private startRowIssues(row: Record<string, unknown>, institutionId: number, valid: boolean): Issue[] {
    const state = this.importState as ImportState;
    const key = this.rowKey({
      institution_id: institutionId,
      name: String(row.name),
      ...(institutionId === CASH_INSTITUTION_ID
        ? NO_NUMBERS
        : {
            account_number: (row.account_number as string | null | undefined) || null,
            iban: (row.iban as string | null | undefined) || null,
          }),
    });
    const stored = state.stored.get(key);
    const accountCurrency = stored
      ? stored.currency
      : state.added.has(key)
        ? (state.added.get(key) as string | null)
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
    if (valid && issues.length === 0 && !stored && !state.added.has(key)) state.added.set(key, accountCurrency);
    return issues;
  }

  /**
   * The issues of the numbers of an account: no other account of the institution has them.
   * @returns the issues, and the account with its numbers, which an import counts for the rows after it; none for
   * an account of Cash, which has no numbers.
   */
  private numberRowIssues(
    row: Record<string, unknown>,
    institutionId: unknown,
  ): { issues: Issue[]; account?: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'> } {
    const issues = super.rowIssues(row);
    if (typeof institutionId !== 'number' || institutionId === CASH_INSTITUTION_ID) return { issues };
    const importing = this.importing;
    const account = {
      institution_id: institutionId,
      name: String(row.name),
      account_number: (row.account_number as string | null | undefined) || null,
      iban: (row.iban as string | null | undefined) || null,
    };
    const key = this.rowKey(account);
    const sameAccount = (other: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'>) =>
      importing !== undefined && this.rowKey(other) === key;
    const others = [
      ...this.repository.find({ institution_id: institutionId }).filter((other) => other.id !== row.id),
      ...(importing ?? []).filter((other) => other.institution_id === institutionId),
    ].filter((other) => !sameAccount(other));
    issues.push(...numberIssues(account, others));
    return { issues, account };
  }

  /**
   * An import checks the numbers of each row against the rows read before it too. A row may also bring a start
   * balance, under `start_date`, `start_amount`, and `start_currency`: a file names an account once per start
   * balance. A row of a stored account adds the start balance of a new currency or updates a changed one, and is a
   * duplicate when it brings nothing new.
   */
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
    this.importing = [];
    this.importState = {
      origin: opts.origin,
      stored: new Map(this.repository.find({}).map((account) => [this.rowKey(account), account])),
      added: new Map(),
      pending: [],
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
      this.importing = undefined;
      this.importState = undefined;
    }
  }

  protected override importSchema(formats: Formats): z.ZodObject<z.ZodRawShape> {
    const fields = this.startBalances.fileFields;
    return super
      .importSchema(formats)
      .extend(Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.schemaImport(formats)])));
  }

  /** Import also reads the start columns, and exports write them. */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    return { ...description, importFields: { required, optional: [...optional, ...Object.keys(START_COLUMNS)] } };
  }

  /** With a start column among the columns, an account is one row per start balance, or one row without them. */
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

  /** Writes the accounts, then the start balances the rows of the import brought. */
  protected override write(
    rows: AccountInsert[],
    onDuplicate: DuplicatePolicy,
  ): WriteCounts<AccountDto, AccountInsert> {
    const written = super.write(rows, onDuplicate);
    const state = this.importState;
    if (!state) return written;
    const ids = new Map(this.repository.find({}).map((account) => [this.rowKey(account), account.id]));
    for (const { key, balance } of state.pending) {
      const id = ids.get(key);
      if (id !== undefined) this.startBalances.set(id, balance, state.origin);
    }
    const count = (counts: 'imported' | 'updated') => state.pending.filter((p) => p.counts === counts).length;
    return {
      ...written,
      imported: written.imported + count('imported'),
      updated: written.updated + count('updated'),
    };
  }

  /** An account of Cash has no numbers. */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.institution_id === CASH_INSTITUTION_ID ? { ...row, ...NO_NUMBERS } : row;
  }

  /**
   * Accounts as the records that point at them name them, under `ACCOUNT_LABEL`. Any other field as stored.
   * @param key - field key.
   * @returns the values by id.
   */
  override labelsBy(key: string): Map<number, string> {
    if (key !== ACCOUNT_LABEL) return super.labelsBy(key);
    return new Map(this.choices().map((account) => [account.id, account.label]));
  }

  /** Under `ACCOUNT_LABEL`, two labels are the same when they are the same text. Any other field as it compares. */
  override matchKey(key: string, value: unknown): unknown {
    return key === ACCOUNT_LABEL ? value : super.matchKey(key, value);
  }

  /**
   * The stored account a file row names: among the accounts of the institution when it is given, else among all; by
   * the name, ignoring case, and by the number, as `accountsByNumber` finds it, each when given. With an institution
   * and a name and no number, the account of both without numbers is the one named. One account is it; of several,
   * the only active one.
   * @example
   * accounts.lookup({ institution: 'Fio', name: 'Main', number: '3344' });
   * // => { ok: false, issues: [{ field: 'account_id', message: "Couldn't find the account by institution=Fio, name=Main, number=3344" }] }
   * @param criteria - the parts the row gives; a blank part is not given.
   * @param role - what the account is in the message.
   * @returns the account, or the issue to report under the row.
   */
  lookup(criteria: AccountCriteria, role = 'account'): Result<AccountDto> {
    const fail = (message: string): Result<never> => ({ ok: false, issues: [{ field: 'account_id', message }] });
    const text = (value: string | null | undefined) => (value ?? '').trim();
    const given = { institution: text(criteria.institution), name: text(criteria.name), number: text(criteria.number) };
    const parts = Object.entries(given)
      .filter(([, value]) => value)
      .map(([part, value]) => `${part}=${value}`)
      .join(', ');
    if (!parts) return fail(`${role.charAt(0).toUpperCase()}${role.slice(1)} is required`);
    const institution = given.institution ? this.institutionOf(given.institution) : null;
    // An account of Cash has no numbers, so a row of Cash is found by its name.
    const number = institution?.id === CASH_INSTITUTION_ID ? '' : given.number;
    const name = given.name && this.fields.name.matchKey(given.name);
    const named = (given.institution && !institution ? [] : this.choices()).filter(
      (account) =>
        (!institution || account.institution_id === institution.id) &&
        (!name || this.fields.name.matchKey(account.name) === name),
    );
    // With an institution and a name and no number, an account of both without numbers is the one named.
    const plain = institution && name && !number ? named.filter((account) => !shownNumber(account)) : [];
    const found = number ? accountsByNumber(named, number) : plain.length === 1 ? plain : named;
    const active = found.filter((account) => account.status === 'active');
    const one = found.length === 1 ? found[0] : active.length === 1 ? active[0] : undefined;
    if (one) return { ok: true, data: one };
    return fail(found.length === 0 ? `Couldn't find the ${role} by ${parts}` : `Several ${role}s match ${parts}`);
  }

  /**
   * Registers a listener of written accounts: created, updated, or imported ones.
   * @param listener - called after accounts were written.
   */
  onWritten(listener: () => void): void {
    this.writtenListeners.push(listener);
  }

  /** Tells the listeners that accounts were written. */
  protected override afterWrite(rows: AccountDto[]): void {
    super.afterWrite(rows);
    for (const listener of this.writtenListeners) listener();
  }

  /**
   * Accounts the account fields of the records offer.
   * @returns active accounts, then closed ones; in each group the accounts of Cash first, then by institution name,
   * then by name, then by shown number.
   */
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

  /**
   * Ids of the accounts in the order records sort by account: institution name, account name, shown number.
   * @returns the ids.
   */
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

  /**
   * Ids of the accounts a balance filter or search matches.
   * @param match - institutions the accounts must have, and a text their institution name, name, or numbers must
   * contain, ignoring case; a part left out matches every account.
   * @returns the ids.
   */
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

  /**
   * The currency stays while records need it; an account with records stays with its institution. An account of
   * Cash has no numbers.
   */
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

  /** Like `update` for every selected account; accounts must still differ after the change. */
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
          .map((account) => this.rowKey(account)),
      );
      for (const account of selected) {
        const institution_id = institutionId ?? account.institution_id;
        // An account of Cash keeps no numbers, so it is compared without them.
        const numbers = institution_id === CASH_INSTITUTION_ID ? NO_NUMBERS : account;
        const key = this.rowKey({ ...numbers, institution_id, name: name ?? account.name });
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
        NO_NUMBERS,
      );
    return result;
  }

  /** Accounts are the same when institution, name ignoring case, and shown number match. */
  protected override splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const stored = this.repository.find({});
    const current = stored.find((account) => account.id === id);
    const seen = new Set(stored.filter((account) => account.id !== id).map((account) => this.rowKey(account)));
    const fresh: Record<string, unknown>[] = [];
    const taken: Record<string, unknown>[] = [];
    for (const row of rows) {
      const key = this.rowKey({ ...current, ...row } as AccountDto);
      if (seen.has(key)) taken.push(row);
      else {
        seen.add(key);
        fresh.push(row);
      }
    }
    return { fresh, taken: this.withoutStartRows(rows, taken) };
  }

  /**
   * In an import, a row whose account is taken still counts when it brings the start balance of a new currency, or
   * another start balance of a currency: it is not a duplicate then. The start balances of the rows are kept until
   * the accounts are written.
   * @param rows - the rows of the file, in order.
   * @param taken - the rows whose account is stored or named by a row before.
   * @returns the taken rows that bring nothing new.
   */
  private withoutStartRows(rows: Record<string, unknown>[], taken: Record<string, unknown>[]) {
    const state = this.importState;
    if (!state) return taken;
    const duplicates = new Set(taken);
    // What every account has by now: the stored start balances, then those of the rows before.
    const known = new Map<string, Map<string, Omit<StartBalance, 'currency'>>>();
    const startBalances = this.startBalances.all();
    const balancesOf = (key: string) => {
      if (!known.has(key)) {
        const stored = state.stored.get(key);
        known.set(key, new Map((stored ? startBalances(stored.id) : []).map((balance) => [balance.currency, balance])));
      }
      return known.get(key) as Map<string, Omit<StartBalance, 'currency'>>;
    };
    for (const row of rows) {
      const { start_date: date, start_amount: amount, start_currency } = row as StartCells;
      if (date == null || amount == null) continue;
      const key = this.rowKey(row as AccountDto);
      const stored = state.stored.get(key);
      const currency = start_currency ?? (stored ? stored.currency : state.added.get(key));
      if (!currency) continue;
      const before = balancesOf(key).get(currency);
      if (before && sameStartBalance(before, { date, amount })) continue;
      balancesOf(key).set(currency, { date, amount });
      const counts = !duplicates.has(row) ? null : before === undefined ? 'imported' : 'updated';
      state.pending.push({ key, balance: { currency, amount, date }, counts });
      duplicates.delete(row);
    }
    return taken.filter((row) => duplicates.has(row));
  }

  /** Search also finds an account by the name of its institution. */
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

  /** Sorting by institution orders accounts by the name of the institution. */
  protected override toRepoSort(sortBy?: keyof AccountDto, sortOrder?: 'asc' | 'desc'): SortSpec<AccountDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'institution_id', 'name');
  }

  protected override get batchFields(): string[] {
    return ['institution_id', 'name', 'currency', 'status'];
  }

  /** What makes an account the same as another: institution, name ignoring case, shown number. */
  private rowKey(row: Pick<AccountDto, 'institution_id' | 'name' | 'account_number' | 'iban'>): string {
    return JSON.stringify([row.institution_id, this.fields.name.matchKey(row.name), shownNumber(row)]);
  }

  /** The institution a file row names: the institution of that name, then the broker of that code, ignoring case. */
  private institutionOf(text: string): InstitutionDto | null {
    const all = this.institutions.choices();
    const name = this.institutions.matchKey('name', text);
    const code = this.institutions.matchKey('code', text);
    return (
      all.find((institution) => this.institutions.matchKey('name', institution.name) === name) ??
      all.find((institution) => institution.code && this.institutions.matchKey('code', institution.code) === code) ??
      null
    );
  }

  /**
   * Why an account does not move to another institution: records point at it, the ones that keep it from being
   * deleted.
   * @param account - the stored account.
   * @param institutionId - the institution asked for; none when it is not changed.
   */
  private institutionIssue(account: AccountDto, institutionId: unknown): Issue | undefined {
    if (typeof institutionId !== 'number' || institutionId === account.institution_id) return undefined;
    if (institutionId === CASH_INSTITUTION_ID && (this.cardCurrencies?.(account.id).length ?? 0) > 0)
      return { field: 'institution_id', message: errorCardsToCash };
    if (this.relations(account.id).length === 0) return undefined;
    return { field: 'institution_id', message: errorInstitutionInUse };
  }

  /**
   * Why an account cannot take a currency: it has records, cards, or start balances in other currencies.
   * @param account - the stored account.
   * @param currency - the currency a patch gives it; nothing for none.
   * @param startBalances - whether the stored start balances count; not when the write replaces them.
   * @returns the issue, or undefined when the account can take it.
   */
  private currencyIssue(account: AccountDto, currency: unknown, startBalances = true): Issue | undefined {
    const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
    if (!this.currencyCodes.includes(code)) return undefined;
    const used = this.relations(account.id).flatMap((relation) => relation.currencies);
    if (used.some((currency) => currency !== code))
      return { field: 'currency', message: 'Account has records in other currencies' };
    if ((this.cardCurrencies?.(account.id) ?? []).some((currency) => currency !== code))
      return { field: 'currency', message: 'Account has cards in other currencies' };
    if (startBalances && this.startBalances.of(account.id).some((balance) => balance.currency !== code))
      return { field: 'currency', message: errorStartBalancesInOtherCurrencies };
    return undefined;
  }
}
