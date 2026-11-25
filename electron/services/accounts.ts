import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { accounts, InstitutionKind, Repository, SortSpec } from '@db';
import { accountStatuses, accountTypes } from '@db';
import {
  CurrencyCodeField,
  EnumField,
  errorDuplicate,
  errorUnknownReference,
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

export const errorLastFour = 'Last four digits must be 4 digits';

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
    type: new EnumField('type', accountTypes).capitalized().default('account'),
    last_four: new LastFourField().nullable(),
    status: new EnumField('status', accountStatuses).capitalized().default('active'),
  }) as const satisfies FieldsOf<AccountDto>;

type Fields = ReturnType<typeof fields>;

export type AccountDto = InferSelectModel<typeof accounts>;
export type AccountInsert = InferInsertModel<typeof accounts>;
export type AccountField = keyof AccountDto;

/** An account as the account fields of the records offer it. */
export type AccountChoice = AccountDto & {
  institution_name: string;
  institution_kind: InstitutionKind;
  /** The account as export and messages name it: `Monobank - Black •• 1234`. */
  label: string;
};

/** What names an account outside this installation: its institution by name or code, its name, its last four. */
export type AccountRef = { institution: string; name: string; last_four?: string | null; type?: string | null };

/** Key under which accounts give the label records show and import. */
export const ACCOUNT_LABEL = 'label';

/** An account with its label, as a field of the records that point at it reads it. */
export type LabelledAccount = AccountDto & { label: string };

/** Marks a label that holds an `AccountRef` of an import file, not the label of a stored account. */
const REF_MARK = 'account-ref:';

/**
 * The label an import puts in the account cell of a record, so the account is found or added by its parts.
 * @param ref - the institution, name, last four digits, and type the file row names.
 */
export function accountRefLabel(ref: AccountRef): string {
  return REF_MARK + JSON.stringify([ref.institution, ref.name, ref.last_four ?? '', ref.type ?? '']);
}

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

/** A label as text; empty for anything that is not text. */
const plainText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Order of institution and account names: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const DUPLICATE: Result<never> = { ok: false, issues: [{ message: errorDuplicate }] };

const IN_USE = 'Accounts with related records cannot be deleted.';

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
  /** Original currencies of the balances of an account; none until balances register. */
  private balanceCurrencies: (accountId: number) => string[] = () => [];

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
   * Registers the balances, so an account keeps its currency while they need it.
   * @param currenciesOf - the original currencies of the balances of the account of this id.
   */
  setBalancesSource(currenciesOf: (accountId: number) => string[]): void {
    this.balanceCurrencies = currenciesOf;
  }

  /** An account of Cash is of the type account and has no last four digits. */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    return row.institution_id === CASH_INSTITUTION_ID ? { ...row, type: 'account', last_four: null } : row;
  }

  /**
   * Adds an account another service's import names: a label of `accountRefLabel` under `ACCOUNT_LABEL` makes an
   * active multi-currency account of that institution, name, last four digits, and type; an institution that
   * matches none is added as a bank. Any other input as `create` takes it.
   */
  override createImported(input: CreateInputOf<Fields> & { [ACCOUNT_LABEL]?: unknown }): Result<AccountDto> {
    const { [ACCOUNT_LABEL]: label, ...rest } = input;
    if (label === undefined) return super.createImported(rest);
    const ref = this.parseRef(label);
    if (!ref) return { ok: false, issues: [{ message: errorUnknownReference('account', plainText(label)) }] };
    let institution = this.institutionOf(ref.institution);
    if (!institution) {
      const added = this.institutions.createImported({ label: ref.institution });
      if (!added.ok) return added;
      institution = added.data;
    }
    return super.createImported({
      institution_id: institution.id,
      name: ref.name,
      type: ref.type?.trim().toLowerCase() || undefined,
      last_four: ref.last_four || undefined,
    });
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

  /**
   * Under `ACCOUNT_LABEL`, two labels are the same when they name the same account: the label of a stored account,
   * or a label of `accountRefLabel`, which names the account `find` answers for its parts, or else a new account of
   * that institution, name, and last four digits. Any other field as the field compares it.
   * @param key - field key.
   * @param value - a value of that field.
   * @returns the comparison key.
   */
  override matchKey(key: string, value: unknown): unknown {
    if (key !== ACCOUNT_LABEL) return super.matchKey(key, value);
    const ref = this.parseRef(value);
    if (ref) {
      const named = this.find(ref);
      return this.refKey(
        named ? { institution: this.institutionName(named), name: named.name, last_four: named.last_four } : ref,
      );
    }
    const stored = this.choices().find((account) => account.label === value);
    if (!stored) return value;
    return this.refKey({ institution: stored.institution_name, name: stored.name, last_four: stored.last_four });
  }

  /**
   * The account a record points at.
   * @param ref - its id, or its institution, name, and last four digits. Without last four digits it names the
   * account without them, or else the only account of that institution and name, or else the only active one.
   * @returns the account, or null when none matches.
   */
  find(ref: number | AccountRef): AccountDto | null {
    if (typeof ref === 'number') return this.get(ref);
    const key = this.refKey(ref);
    const stored = this.choices().map((account) => ({
      account,
      key: this.refKey({ institution: account.institution_name, name: account.name, last_four: account.last_four }),
    }));
    const exact = stored.find((entry) => entry.key === key);
    if (exact || (ref.last_four ?? '').trim()) return exact?.account ?? null;
    const [institution, name] = JSON.parse(key) as string[];
    const named = stored.filter((entry) => {
      const [itsInstitution, itsName] = JSON.parse(entry.key) as string[];
      return itsInstitution === institution && itsName === name;
    });
    if (named.length === 1) return named[0].account;
    const active = named.filter((entry) => entry.account.status === 'active');
    return active.length === 1 ? active[0].account : null;
  }

  /** The name of the institution of an account. */
  private institutionName(account: AccountDto): string {
    return this.institutions.get(account.institution_id)?.name ?? '';
  }

  /**
   * The account a label of `accountRefLabel` names.
   * @param label - the label.
   * @returns the account, or null when the label is no such label or names none.
   */
  findByLabel(label: unknown): AccountDto | null {
    const ref = this.parseRef(label);
    return ref ? this.find(ref) : null;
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

  /** The number of institutions, Cash included: an import that adds accounts may add institutions. */
  institutionCount(): number {
    return this.institutions.choices().length;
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
    const kept = this.currencyIssue(stored, patch.currency);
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
      const kept = this.currencyIssue(account, patch.currency);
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

  protected override get batchFields(): string[] {
    return ['institution_id', 'name', 'type', 'currency', 'status'];
  }

  /** What makes an account the same as another: institution, name ignoring case, last four digits. */
  private rowKey(row: Pick<AccountDto, 'institution_id' | 'name' | 'last_four'>): string {
    return JSON.stringify([row.institution_id, this.fields.name.matchKey(row.name), row.last_four ?? '']);
  }

  /**
   * Comparison key of an account named by its parts; the institution by its name, so the key stays the same once an
   * import adds the institution.
   */
  private refKey(ref: AccountRef): string {
    const institution = this.institutionOf(ref.institution);
    const cash = institution?.id === CASH_INSTITUTION_ID;
    return JSON.stringify([
      this.institutions.matchKey('name', institution?.name ?? ref.institution),
      this.fields.name.matchKey(ref.name),
      cash ? '' : (ref.last_four ?? '').trim(),
    ]);
  }

  /** The parts a label of `accountRefLabel` holds; null for any other value. */
  private parseRef(label: unknown): AccountRef | null {
    if (typeof label !== 'string' || !label.startsWith(REF_MARK)) return null;
    const [institution, name, last_four, type] = JSON.parse(label.slice(REF_MARK.length)) as string[];
    return { institution, name, last_four, type };
  }

  /**
   * The institution an import names: Cash for a blank text, otherwise the institution of that name, then the broker
   * of that code, ignoring case.
   */
  private institutionOf(text: string): InstitutionDto | null {
    const all = this.institutions.choices();
    if (!text.trim()) return all.find((institution) => institution.id === CASH_INSTITUTION_ID) ?? null;
    const name = this.institutions.matchKey('name', text);
    const code = this.institutions.matchKey('code', text);
    return (
      all.find((institution) => this.institutions.matchKey('name', institution.name) === name) ??
      all.find((institution) => institution.code && this.institutions.matchKey('code', institution.code) === code) ??
      null
    );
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
    const others = this.balanceCurrencies(account.id).filter((used) => used !== code);
    if (others.length === 0) return undefined;
    return {
      field: 'currency',
      message: `${account.type === 'card' ? 'Card' : 'Account'} has records in other currencies`,
    };
  }
}
