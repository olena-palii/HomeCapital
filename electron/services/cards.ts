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

type FilterOnlyFields = { institution_id: AccountInstitutionFilter };
type Fields = ReturnType<typeof fields> & FilterOnlyFields;

export type CardDto = InferSelectModel<typeof cards>;
export type CardInsert = InferInsertModel<typeof cards>;
export type CardField = keyof CardDto;

export type CardAccountColumns = Required<Pick<RecordAccountColumns, 'institution_id' | 'institution_name'>> & {
  institution_kind: InstitutionKind;
} & Omit<RecordAccountColumns, 'institution_id' | 'institution_name' | 'institution_kind'>;

type CardList = ImportService<CardDto, CardInsert, Fields>['list'];
export type CardListOptions = NonNullable<Parameters<CardList>[0]>;
export type CardListResult = ReturnType<CardList> & { items: CardAccountColumns[] };

export type CardChoice = CardDto & { institution_id: number; label: string };

const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const byStatusAndName = (a: CardDto, b: CardDto) =>
  Number(a.status === 'closed') - Number(b.status === 'closed') ||
  NAME_ORDER.compare(a.name, b.name) ||
  a.last_four.localeCompare(b.last_four);

const FILE_COLUMNS = ['institution', 'account', 'account_number', 'name', 'currency', 'last_four', 'status'];

const IMPORT_ACCOUNT_HEADER = '\u0000account';

const NO_ACCOUNT_PREFIX = '\u0000no-account:';

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const UNREAD_COLUMN = '';

export class CardService extends ImportService<CardDto, CardInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: CardField[] = ['name', 'last_four'];
  protected defaultSort: SortSpec<CardDto>[] = [{ column: 'name', order: 'asc' }];

  constructor(
    repository: Repository<CardDto, CardInsert>,
    private readonly accounts: AccountService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, now);
    const currencyCodes = currencies.list({ size: ALL_ROWS }).items.map((c) => c.code);
    this.fields = fields(currencyCodes, accounts) as Fields;
  }

  override list(options: CardListOptions = {}): CardListResult {
    const result = super.list(options);
    return { ...result, items: withAccountColumns(result.items, this.accounts) as CardListResult['items'] };
  }

  cardsOf(accountId: number): CardDto[] {
    return this.repository.find({ account_id: accountId }).sort(byStatusAndName);
  }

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

  protected override toRepoFilter(filter: FilterDtoOf<Fields>) {
    const { institution_id: institutionIds, ...own } = filter ?? {};
    const options = super.toRepoFilter(own);
    return accountSearch(accountInstitution(options, this.accounts, institutionIds), this.accounts);
  }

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

  protected override formatField(column: string): (row: Record<string, unknown>) => string {
    if (!(column in ACCOUNT_COLUMNS)) return super.formatField(column);
    return accountColumnFormatter(column as AccountColumn, this.accounts);
  }

  protected override importRows(
    data: string[][],
    opts: ImportOptions & { onDuplicate: DuplicatePolicy; origin: Origin },
  ): ImportResult {
    const [header = [], ...rows] = data;
    const columns = opts.columns as Record<string, string> | undefined;
    const keys = header.map((h) => (columns ? (columns[h] ?? UNREAD_COLUMN) : h));
    const cell = (row: string[], key: AccountColumn) => row[keys.indexOf(key)] ?? '';
    const labels = this.accounts.labelsBy('label');
    const lookupOncePerCriteria = new Map<string, string>();
    const withAccount = [
      [...header, IMPORT_ACCOUNT_HEADER],
      ...rows.map((row) => {
        const criteria = {
          institution: cell(row, 'institution'),
          name: cell(row, 'account'),
          number: cell(row, 'account_number'),
        };
        const key = JSON.stringify(criteria);
        let label = lookupOncePerCriteria.get(key);
        if (label === undefined) {
          const found = this.accounts.lookup(criteria);
          label = found.ok ? (labels.get(found.data.id) ?? '') : NO_ACCOUNT_PREFIX + found.issues[0].message;
          lookupOncePerCriteria.set(key, label);
        }
        return [...header.map((_, i) => row[i] ?? ''), label];
      }),
    ];
    const accountColumnNames = Object.keys(ACCOUNT_COLUMNS);
    const fileAccountColumnsUnread = Object.fromEntries(
      header.map((h, i) => [h, accountColumnNames.includes(keys[i]) ? UNREAD_COLUMN : keys[i]]),
    );
    const result = super.importRows(withAccount, {
      ...opts,
      columns: { ...fileAccountColumnsUnread, [IMPORT_ACCOUNT_HEADER]: 'account_id' },
    });
    const drop = (table: string[][]) => table.map((row) => row.filter((_, i) => i !== header.length));
    return { ...result, duplicateRows: drop(result.duplicateRows), failedRows: drop(result.failedRows) };
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues = super.rowIssues(row);
    const accountIdOrImportLabel = row.account_id;
    if (typeof accountIdOrImportLabel === 'string' && accountIdOrImportLabel.startsWith(NO_ACCOUNT_PREFIX))
      return [{ field: 'account_id', message: accountIdOrImportLabel.slice(NO_ACCOUNT_PREFIX.length) }];
    const account =
      typeof accountIdOrImportLabel === 'number'
        ? this.accounts.get(accountIdOrImportLabel)
        : typeof accountIdOrImportLabel === 'string'
          ? this.accountOfImportLabel(accountIdOrImportLabel)
          : null;
    if (!account) return issues;
    if (account.institution_id === CASH_INSTITUTION_ID) issues.push({ field: 'account_id', message: errorCardOfCash });
    else if (account.currency && row.currency !== account.currency)
      issues.push({ field: 'currency', message: errorCardCurrency(account.currency) });
    return issues;
  }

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
          .map((card) => this.identityKey(card)),
      );
      for (const card of selected) {
        const changed = { ...card, ...parsed.data };
        const issues = this.rowIssues(changed);
        if (issues.length > 0) return { ok: false, issues };
        if (keys.has(this.identityKey(changed))) return { ok: false, issues: [{ message: errorDuplicate }] };
        keys.add(this.identityKey(changed));
      }
    }
    return super.batchUpdate(selection, patch);
  }

  protected override get batchFields(): string[] {
    return ['account_id', 'currency', 'status'];
  }

  protected override splitTakenUnique(
    rows: Record<string, unknown>[],
    id?: number,
  ): { fresh: Record<string, unknown>[]; taken: Record<string, unknown>[] } {
    const stored = this.repository.find({});
    const current = stored.find((card) => card.id === id);
    const takenKeys = new Set(stored.filter((card) => card.id !== id).map((card) => this.identityKey(card)));
    const fresh: Record<string, unknown>[] = [];
    const taken: Record<string, unknown>[] = [];
    for (const row of rows) {
      const key = this.identityKey({ ...current, ...row } as CardDto);
      if (takenKeys.has(key)) taken.push(row);
      else {
        takenKeys.add(key);
        fresh.push(row);
      }
    }
    return { fresh, taken };
  }

  protected override toRepoSort(sortBy?: keyof CardDto, sortOrder?: 'asc' | 'desc'): SortSpec<CardDto>[] {
    return sortByAccount(super.toRepoSort(sortBy, sortOrder), this.accounts);
  }

  private accountOfImportLabel(label: string) {
    return this.accounts.choices().find((account) => account.label === label) ?? null;
  }

  private identityKey(row: Pick<CardDto, 'account_id' | 'name' | 'last_four'>): string {
    return JSON.stringify([row.account_id, this.fields.name.matchKey(row.name), row.last_four]);
  }
}
