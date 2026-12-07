import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { cards, InstitutionKind, Origin, Repository, SortSpec } from '@db';
import { accountStatuses } from '@db';
import { EnumField, errorDuplicate, Field, ImportService, StringField } from './core';
import type {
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
import { AccountCurrencyField, accountIdField } from './accounts';
import {
  ACCOUNT_COLUMNS,
  accountColumnFormatter,
  accountInstitution,
  accountSearch,
  sortByAccount,
  withAccountColumns,
} from './record-accounts';
import type { AccountColumn, RecordAccountColumns } from './record-accounts';
import type { AccountInstitutionFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { CASH_INSTITUTION_ID } from './institutions';

export const errorCardLastFour = 'Last four digits must be 4 digits';
export const errorCardCurrency = (currency: string) => `Card currency must be ${currency}, the currency of its account`;
export const errorCardOfCash = 'Card must belong to an account of a bank, a broker, or an exchange';

/** The last four digits of a card: required, exactly 4 digits. */
class CardLastFourField extends Field {
  constructor() {
    const schema = z.string().regex(/^\d{4}$/, errorCardLastFour);
    const trim = (v: unknown) => (typeof v === 'string' ? v.trim() || undefined : (v ?? undefined));
    super(z.preprocess(trim, schema), z.preprocess(trim, schema.optional()));
  }

  exportFormat(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}

const fields = (currencyCodes: readonly string[], accounts: AccountService) =>
  ({
    account_id: accountIdField('account_id', accounts),
    name: new StringField('name', 20),
    currency: new AccountCurrencyField('currency', currencyCodes).nullable(),
    last_four: new CardLastFourField(),
    status: new EnumField('status', accountStatuses).default('active'),
  }) as const satisfies FieldsOf<CardDto>;

/** The fields and the institution filter, which is not a field: it is only typed here, so the filter DTO names it. */
type Fields = ReturnType<typeof fields> & { institution_id: AccountInstitutionFilter };

export type CardDto = InferSelectModel<typeof cards>;
export type CardInsert = InferInsertModel<typeof cards>;
export type CardField = keyof CardDto;

/** The account of a card and its institution, which listed cards carry. */
export type CardAccountColumns = Required<Pick<RecordAccountColumns, 'institution_id' | 'institution_name'>> & {
  institution_kind: InstitutionKind;
} & Omit<RecordAccountColumns, 'institution_id' | 'institution_name' | 'institution_kind'>;

type CardList = ImportService<CardDto, CardInsert, Fields>['list'];
/** What `CardService.list` takes: filters, sort, and pagination. */
export type CardListOptions = NonNullable<Parameters<CardList>[0]>;
/** What `CardService.list` returns: rows with their account and its institution. */
export type CardListResult = ReturnType<CardList> & { items: CardAccountColumns[] };

/** A card as the card fields offer it: with the institution of its account and its label `Black UAH •• 0727`. */
export type CardChoice = CardDto & { institution_id: number; label: string };

/** Order of card names: ignoring case, numbers by value. */
const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Active cards first, then by name, then by last four digits. */
const byStatusAndName = (a: CardDto, b: CardDto) =>
  Number(a.status === 'closed') - Number(b.status === 'closed') ||
  NAME_ORDER.compare(a.name, b.name) ||
  a.last_four.localeCompare(b.last_four);

/** The columns of a file of cards: the account, as every file names one, then the card. */
const FILE_COLUMNS = ['institution', 'account', 'account_number', 'name', 'currency', 'last_four', 'status'];

/** Header of the column an import adds to its file: the label of the account of each row, or why it has none. */
const ACCOUNT_CELL = '\u0000account';

/** Starts the added cell of a row whose account was not found; the reason follows. */
const NO_ACCOUNT = '\u0000no-account:';

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/** Cards: each leads to an account, where the money stays. */
export class CardService extends ImportService<CardDto, CardInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: CardField[] = ['name', 'last_four'];
  protected defaultSort: SortSpec<CardDto>[] = [{ column: 'name', order: 'asc' }];

  /**
   * @param repository - storage of cards.
   * @param accounts - the accounts cards lead to.
   * @param currencies - the supported currencies.
   * @param now - clock of the import.
   */
  constructor(
    repository: Repository<CardDto, CardInsert>,
    private readonly accounts: AccountService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, now);
    const currencyCodes = currencies.list({ size: ALL }).items.map((c) => c.code);
    this.fields = fields(currencyCodes, accounts) as Fields;
  }

  /** Lists cards; each row also has the columns of its account and of the institution of that account. */
  override list(options: CardListOptions = {}): CardListResult {
    const result = super.list(options);
    return { ...result, items: withAccountColumns(result.items, this.accounts) as CardListResult['items'] };
  }

  /**
   * The cards of an account, as Account Details lists them.
   * @param accountId - the account.
   * @returns active cards first, then by name.
   */
  cardsOf(accountId: number): CardDto[] {
    return this.repository.find({ account_id: accountId }).sort(byStatusAndName);
  }

  /**
   * Cards the card fields offer.
   * @returns active cards, then closed ones, each by name; with the institution of its account and its label.
   */
  choices(): CardChoice[] {
    const institutions = new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
    return this.repository
      .find({})
      .sort(byStatusAndName)
      .map((card) => ({
        ...card,
        institution_id: institutions.get(card.account_id) ?? 0,
        label: [card.name, card.currency ?? '', `•• ${card.last_four}`].filter(Boolean).join(' '),
      }));
  }

  /**
   * The institution filter keeps the cards of the accounts of those institutions; search also finds a card by the
   * name of its account and of the institution of that account.
   */
  protected override toRepoFilter(filter: FilterDtoOf<Fields>) {
    const { institution_id: institutionIds, ...own } = filter ?? {};
    const options = super.toRepoFilter(own);
    return accountSearch(accountInstitution(options, this.accounts, institutionIds), this.accounts);
  }

  /** What callers may send: a file names the account of a card by its institution, name, and number. */
  override describe(): ServiceDescription {
    const description = super.describe();
    const { required, optional } = description.importFields;
    const own = (fields: string[]) => fields.filter((field) => field !== 'account');
    return {
      ...description,
      importFields: {
        required: own(required),
        optional: ['institution', 'account', 'account_number', ...own(optional)],
      },
    };
  }

  protected override exportColumns(): string[] {
    return [...FILE_COLUMNS];
  }

  /** The columns of an export file that name the account of a card. */
  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!(column in ACCOUNT_COLUMNS)) return super.formatField(column);
    return accountColumnFormatter(column as AccountColumn, this.accounts);
  }

  /**
   * An import file names the account of a card by its institution, name, and number. The row gets the stored account
   * they name; a row that names none, or several, fails. Nothing is added.
   */
  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    // With a mapping, a column it leaves out is not read.
    const keys = header.map((h) => (columns ? (columns[h] ?? '') : h));
    const cell = (row: string[], key: AccountColumn) => row[keys.indexOf(key)] ?? '';
    const labels = this.accounts.labelsBy('label');
    // A file names an account on many rows: each account it names is looked up once.
    const lookups = new Map<string, string>();
    const withAccount = [
      [...header, ACCOUNT_CELL],
      ...rows.map((row) => {
        const criteria = {
          institution: cell(row, 'institution'),
          name: cell(row, 'account'),
          number: cell(row, 'account_number'),
        };
        const key = JSON.stringify(criteria);
        let label = lookups.get(key);
        if (label === undefined) {
          const found = this.accounts.lookup(criteria);
          label = found.ok ? (labels.get(found.data.id) ?? '') : NO_ACCOUNT + found.issues[0].message;
          lookups.set(key, label);
        }
        return [...header.map((_, i) => row[i] ?? ''), label];
      }),
    ];
    // The file's own account columns are read only through the added column.
    const named = Object.keys(ACCOUNT_COLUMNS);
    const mapped = Object.fromEntries(header.map((h, i) => [h, named.includes(keys[i]) ? '' : keys[i]]));
    const result = super.importRows(withAccount, { ...opts, columns: { ...mapped, [ACCOUNT_CELL]: 'account_id' } });
    const drop = (table: string[][]) => table.map((row) => row.filter((_, i) => i !== header.length));
    return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
  }

  /** The account of a card is not of Cash; the card of an account with a currency has that currency. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = super.rowIssues(row);
    const cell = row.account_id;
    if (typeof cell === 'string' && cell.startsWith(NO_ACCOUNT))
      return [{ field: 'account_id', message: cell.slice(NO_ACCOUNT.length) }];
    const account =
      typeof cell === 'number' ? this.accounts.get(cell) : typeof cell === 'string' ? this.accountOfLabel(cell) : null;
    if (!account) return issues;
    if (account.institution_id === CASH_INSTITUTION_ID) issues.push({ field: 'account_id', message: errorCardOfCash });
    else if (account.currency && row.currency !== account.currency)
      issues.push({ field: 'currency', message: errorCardCurrency(account.currency) });
    return issues;
  }

  /** Like `update` for every selected card: each must still pass the checks of a card, and cards must still differ. */
  override batchUpdate(
    selection: TableSelection<FilterDtoOf<Fields>, CardDto>,
    patch: Partial<CreateInputOf<Fields>>,
  ): Result<UpdateResult> {
    const parsed = this.parsePatch(patch);
    if (parsed.ok) {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      const ids = new Set(selected.map((card) => card.id));
      const keys = new Set(
        this.repository
          .find({})
          .filter((card) => !ids.has(card.id))
          .map((card) => this.rowKey(card)),
      );
      for (const card of selected) {
        const changed = { ...card, ...parsed.data };
        const issues = this.rowIssues(changed);
        if (issues.length > 0) return { ok: false, issues };
        if (keys.has(this.rowKey(changed))) return { ok: false, issues: [{ message: errorDuplicate }] };
        keys.add(this.rowKey(changed));
      }
    }
    return super.batchUpdate(selection, patch);
  }

  protected override get batchFields(): string[] {
    return ['account_id', 'currency', 'status'];
  }

  /** Cards are the same when the account, the name ignoring case, and the last four digits match. */
  protected override splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const stored = this.repository.find({});
    const current = stored.find((card) => card.id === id);
    const seen = new Set(stored.filter((card) => card.id !== id).map((card) => this.rowKey(card)));
    const fresh: Record<string, unknown>[] = [];
    const taken: Record<string, unknown>[] = [];
    for (const row of rows) {
      const key = this.rowKey({ ...current, ...row } as CardDto);
      if (seen.has(key)) taken.push(row);
      else {
        seen.add(key);
        fresh.push(row);
      }
    }
    return { fresh, taken };
  }

  /** Sorting by account orders cards by institution name, then account name, then shown number. */
  protected override toRepoSort(sortBy?: keyof CardDto, sortOrder?: 'asc' | 'desc'): SortSpec<CardDto>[] {
    return sortByAccount(super.toRepoSort(sortBy, sortOrder), this.accounts);
  }

  /** The account an import row names by its label. */
  private accountOfLabel(label: string) {
    return this.accounts.choices().find((account) => account.label === label) ?? null;
  }

  /** What makes a card the same as another: account, name ignoring case, last four digits. */
  private rowKey(row: Pick<CardDto, 'account_id' | 'name' | 'last_four'>): string {
    return JSON.stringify([row.account_id, this.fields.name.matchKey(row.name), row.last_four]);
  }
}
