import { z } from 'zod';
import type { InstitutionKind, Relation, Repository, SortSpec } from '@db';
import { accountStatuses, accountTypes } from '@db';
import {
  CurrencyCodeField,
  EnumField,
  errorDuplicate,
  Field,
  ForeignIdField,
  ImportService,
  StringField,
} from './core';
import type {
  BatchDeleteResult,
  CreateInputOf,
  FieldsOf,
  FilterDtoOf,
  ForeignIdSource,
  Formats,
  Issue,
  Result,
  TableSelection,
  UpdateResult,
} from './core';
import { CASH_INSTITUTION_ID, institutionIdField } from './institutions';
import type { InstitutionDto, InstitutionService } from './institutions';
import type { CurrencyService } from './currencies';
import { identifierKey, identifiersOf } from './account-store';
import type { AccountRow, AccountRowInsert } from './account-store';

export const errorLastFour = 'Last four digits must be 4 digits';
export const errorIdentifierUsed = (value: string, account: string) =>
  `Identifier "${value}" is used by account "${account}"`;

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
 * The last four digits of an account or a card: optional, exactly 4 digits. Import also takes a full number and
 * keeps its last four digits. Sorts as stored.
 */
class LastFourField extends Field {
  constructor() {
    const schema = z.string().regex(/^\d{4}$/, errorLastFour);
    const trim = (v: unknown) => (typeof v === 'string' ? v.trim() || undefined : (v ?? undefined));
    const full = (v: unknown) => trim(typeof v === 'string' ? lastFourOf(v) : v);
    super(
      z.preprocess(trim, schema),
      z.preprocess(trim, schema.optional()),
      z.preprocess(full, schema),
      z.preprocess(full, schema.optional()),
    );
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

/**
 * The identifiers of an account: values the statements of its institution use for it. A file writes them in one
 * cell, separated by `; `.
 */
class IdentifiersField extends Field {
  constructor() {
    const schema = z.array(z.string());
    const cell = (v: unknown) =>
      typeof v === 'string'
        ? v
            .split(';')
            .map((value) => value.trim())
            .filter(Boolean)
        : (v ?? undefined);
    super(schema, schema.optional(), z.preprocess(cell, schema), z.preprocess(cell, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return Array.isArray(value) ? value.join('; ') : '';
  }
}

/**
 * Currency of an account: a supported code, or none for a multi-currency account. Export writes `MULTI_CURRENCY`
 * for none; import reads a blank cell or that text, ignoring case, as none.
 */
class AccountCurrencyField extends Field {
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
    type: new EnumField('type', accountTypes).default('account'),
    last_four: new LastFourField().nullable(),
    status: new EnumField('status', accountStatuses).default('active'),
    identifiers: new IdentifiersField().optional(),
  }) as const satisfies FieldsOf<AccountDto>;

type Fields = ReturnType<typeof fields>;

export type AccountDto = AccountRow;
export type AccountInsert = AccountRowInsert;
export type AccountField = keyof AccountDto;

/** An account as the account fields of the records offer it. */
export type AccountChoice = AccountDto & {
  institution_name: string;
  institution_kind: InstitutionKind;
  /** The account as export and messages name it: `Monobank - Black •• 1234`. */
  label: string;
};

/** What a file row says about an account; every part is optional, and a blank part is not given. */
export type AccountCriteria = {
  /** The name of an institution, or the code of a broker. */
  institution?: string | null;
  /** `Account` or `Card`. */
  type?: string | null;
  name?: string | null;
  /** Four digits, or a longer number whose last four characters are read. */
  last_four?: string | null;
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
export type AccountListResult = ReturnType<AccountList> & { items: AccountInstitutionColumns[] };

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Order of institution and account names: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const DUPLICATE: Result<never> = { ok: false, issues: [{ message: errorDuplicate }] };

const IN_USE = 'Accounts with related records cannot be deleted.';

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

/** What accounts ask of the statement imports, which register themselves. */
export type StatementImportsSource = {
  /** The number of imports with a statement of the account. */
  countOf: (accountId: number) => number;
  /** Deletes the imports left without statements. */
  removeEmpty: () => void;
};

/**
 * Accounts: where the money of one institution is held. An account of Cash has only a name, a currency, and a
 * status.
 */
export class AccountService extends ImportService<AccountDto, AccountInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: AccountField[] = ['name', 'last_four'];
  protected defaultSort: SortSpec<AccountDto>[] = [
    { column: 'institution_id', order: 'asc' },
    { column: 'name', order: 'asc' },
  ];
  private readonly currencyCodes: string[];
  private transferCount?: (accountId: number) => number;
  private statementImports?: StatementImportsSource;

  /**
   * @param repository - storage of accounts.
   * @param institutions - the institutions accounts belong to.
   * @param currencies - the supported currencies.
   * @param now - clock of the import.
   */
  constructor(
    repository: Repository<AccountDto, AccountInsert>,
    private readonly institutions: InstitutionService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, now);
    this.currencyCodes = currencies.list({ size: ALL }).items.map((c) => c.code);
    this.fields = fields(this.currencyCodes, institutions);
  }

  /** Lists accounts; each row also has the name and kind of its institution. */
  override list(options: AccountListOptions = {}): AccountListResult {
    const result = super.list(options);
    return { ...result, items: this.withInstitution(result.items) };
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
   * No other account of the institution has an identifier of the account, compared ignoring case and spaces. Two
   * accounts may share their last four digits, as two cards may.
   */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = super.rowIssues(row);
    const lastFour = (row.last_four as string | null | undefined) ?? null;
    const values = identifiersOf(lastFour, (row.identifiers as string[]) ?? []);
    if (values.length === 0) return issues;
    const others = this.repository
      .find({ institution_id: row.institution_id as number })
      .filter((account) => account.id !== row.id);
    for (const value of values) {
      const owner = others.find((account) =>
        account.identifiers.some(
          (other) =>
            identifierKey(other) === identifierKey(value) && !(value === lastFour && other === account.last_four),
        ),
      );
      if (owner) return [...issues, { field: 'identifiers', message: errorIdentifierUsed(value, owner.name) }];
    }
    return issues;
  }

  /** An account of Cash is of the type account and has no last four digits. */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.institution_id === CASH_INSTITUTION_ID ? { ...row, type: 'account', last_four: null } : row;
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
   * The stored account a file row names. With an institution and a name, it is the account of both with exactly the
   * given last four digits, none when they are not given. Otherwise it is the only account that matches every given
   * part, or the only active one of several.
   * @example
   * accounts.lookup({ institution: 'Monobank', name: 'Blak' });
   * // => { ok: false, issues: [{ field: 'account_id', message: "Couldn't find the account by institution=Monobank, name=Blak" }] }
   * @param criteria - the parts the row gives; a blank part is not given.
   * @param role - what the account is in the message.
   * @returns the account, or the issue to report under the row.
   */
  lookup(criteria: AccountCriteria, role = 'account'): Result<AccountDto> {
    const fail = (message: string): Result<never> => ({ ok: false, issues: [{ field: 'account_id', message }] });
    const text = (value: string | null | undefined) => (value ?? '').trim();
    const given = {
      institution: text(criteria.institution),
      type: text(criteria.type),
      name: text(criteria.name),
      'last 4 digits': lastFourOf(text(criteria.last_four)),
    };
    const parts = Object.entries(given)
      .filter(([, value]) => value)
      .map(([part, value]) => `${part}=${value}`)
      .join(', ');
    if (!parts) return fail(`${role.charAt(0).toUpperCase()}${role.slice(1)} is required`);
    const institution = given.institution ? this.institutionOf(given.institution) : null;
    // An account of Cash has no last four digits, so a row of Cash is not asked for them.
    const digits = institution?.id === CASH_INSTITUTION_ID ? '' : given['last 4 digits'];
    const type = given.type.toLowerCase();
    const name = given.name && this.fields.name.matchKey(given.name);
    const matching = (given.institution && !institution ? [] : this.choices()).filter(
      (account) =>
        (!institution || account.institution_id === institution.id) &&
        (!type || account.type === type) &&
        (!name || this.fields.name.matchKey(account.name) === name),
    );
    const exact = institution && name ? matching.find((account) => (account.last_four ?? '') === digits) : undefined;
    if (exact) return { ok: true, data: exact };
    const found = digits ? matching.filter((account) => account.last_four === digits) : matching;
    const active = found.filter((account) => account.status === 'active');
    const one = found.length === 1 ? found[0] : active.length === 1 ? active[0] : undefined;
    if (one) return { ok: true, data: one };
    return fail(found.length === 0 ? `Couldn't find the ${role} by ${parts}` : `Several ${role}s match ${parts}`);
  }

  /**
   * Accounts the account fields of the records offer.
   * @returns active accounts, then closed ones; in each group the accounts of Cash first, then by institution name,
   * then by name.
   */
  choices(): AccountChoice[] {
    const byId = new Map(this.institutions.choices().map((institution) => [institution.id, institution]));
    return this.repository
      .find({})
      .map((account) => {
        const institution = byId.get(account.institution_id) as InstitutionDto;
        const number = account.last_four ? ` •• ${account.last_four}` : '';
        return {
          ...account,
          institution_name: institution.name,
          institution_kind: institution.kind,
          label: `${institution.name} - ${account.name}${number}`,
        };
      })
      .sort(
        (a, b) =>
          Number(a.status === 'closed') - Number(b.status === 'closed') ||
          Number(b.institution_id === CASH_INSTITUTION_ID) - Number(a.institution_id === CASH_INSTITUTION_ID) ||
          NAME_ORDER.compare(a.institution_name, b.institution_name) ||
          NAME_ORDER.compare(a.name, b.name) ||
          (a.last_four ?? '').localeCompare(b.last_four ?? ''),
      );
  }

  /**
   * Ids of the accounts in the order records sort by account: institution name, account name, last four digits.
   * @returns the ids.
   */
  rank(): number[] {
    return this.choices()
      .sort(
        (a, b) =>
          NAME_ORDER.compare(a.institution_name, b.institution_name) ||
          NAME_ORDER.compare(a.name, b.name) ||
          (a.last_four ?? '').localeCompare(b.last_four ?? ''),
      )
      .map((account) => account.id);
  }

  /**
   * Ids of the accounts a balance filter or search matches.
   * @param match - institutions and types the accounts must have, and a text their institution name, name, or last
   * four digits must contain, ignoring case; a part left out matches every account.
   * @returns the ids.
   */
  idsMatching(match: { institutionIds?: number[]; types?: string[]; term?: string }): number[] {
    const term = match.term?.trim().toLowerCase();
    return this.choices()
      .filter((account) => !match.institutionIds?.length || match.institutionIds.includes(account.institution_id))
      .filter((account) => !match.types?.length || match.types.includes(account.type))
      .filter(
        (account) =>
          !term ||
          [account.institution_name, account.name, account.last_four ?? ''].some((text) =>
            text.toLowerCase().includes(term),
          ),
      )
      .map((account) => account.id);
  }

  /**
   * An account of Cash stays of the type account without last four digits. The currency stays while balances need
   * it.
   */
  override update(id: number, patch: Partial<CreateInputOf<Fields>>): Result<AccountDto> {
    const stored = this.get(id);
    if (!stored) return super.update(id, patch);
    const kept = this.currencyIssue(stored, patch.currency) ?? this.institutionIssue(stored, patch.institution_id);
    if (kept) return { ok: false, issues: [kept] };
    const institutionId = typeof patch.institution_id === 'number' ? patch.institution_id : stored.institution_id;
    if (institutionId !== CASH_INSTITUTION_ID) return super.update(id, patch);
    return super.update(id, { ...patch, type: 'account', last_four: '' });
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
        // An account of Cash keeps no last four digits, so it is compared without them.
        const institution_id = institutionId ?? account.institution_id;
        const last_four = institution_id === CASH_INSTITUTION_ID ? null : account.last_four;
        const key = this.rowKey({ institution_id, name: name ?? account.name, last_four });
        if (keys.has(key)) return DUPLICATE;
        keys.add(key);
      }
    }
    const result = super.batchUpdate(selection, patch);
    const cash = this.repository
      .find({ institution_id: CASH_INSTITUTION_ID })
      .filter((account) => account.type !== 'account' || account.last_four !== null);
    if (cash.length > 0)
      this.repository.update(
        cash.map((account) => account.id),
        { type: 'account', last_four: null },
      );
    return result;
  }

  /** Accounts are the same when institution, name, and last four digits match, ignoring case. */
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
    return { fresh, taken };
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

  /** The columns of the table, the identifiers after the last four digits. */
  protected override exportColumns(): string[] {
    const columns = super.exportColumns();
    const at = columns.indexOf('last_four') + 1;
    return [...columns.slice(0, at), 'identifiers', ...columns.slice(at)];
  }

  protected override get batchFields(): string[] {
    return ['institution_id', 'name', 'type', 'currency', 'status'];
  }

  /** What makes an account the same as another: institution, name ignoring case, last four digits. */
  private rowKey(row: Pick<AccountDto, 'institution_id' | 'name' | 'last_four'>): string {
    return JSON.stringify([row.institution_id, this.fields.name.matchKey(row.name), row.last_four ?? '']);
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
    if (this.relations(account.id).length === 0) return undefined;
    return { field: 'institution_id', message: errorInstitutionInUse };
  }

  /**
   * Why an account cannot take a currency: it has balances in other currencies. The message names a card as Card.
   * @param account - the stored account.
   * @param currency - the currency a patch gives it; nothing for none.
   * @returns the issue, or undefined when the account can take it.
   */
  private currencyIssue(account: AccountDto, currency: unknown): Issue | undefined {
    const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
    if (!this.currencyCodes.includes(code)) return undefined;
    const used = this.relations(account.id).flatMap((relation) => relation.currencies);
    const others = used.filter((currency) => currency !== code);
    if (others.length === 0) return undefined;
    return {
      field: 'currency',
      message: `${account.type === 'card' ? 'Card' : 'Account'} has records in other currencies`,
    };
  }
}
