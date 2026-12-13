import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { rowOrders } from '@db';
import type { FilterOptions, ListResult, Repository, RowOrder, Selection, SortSpec, statementFormats } from '@db';
import { errorNotFound, errorRowOrder, inTransaction, localDate } from './core';
import type { BatchDeleteResult, Issue, Result, Transact } from './core';
import type { FileService, SaveFileResult } from './files';
import type { AccountChoice, AccountDto } from './accounts';
import { shownNumber } from './accounts';
import { commissionPayers, errorAccountOfInstitution, errorCommissionPayer } from './transactions';
import type { CommissionPayer } from './transactions';
import { errorStepAccount, takesOtherSide } from './institutions';
import type { InstitutionService } from './institutions';
import type { AccountService } from './accounts';
import type { CardService } from './cards';
import { UTC, errorTimeZone } from './time-zones';
import type { TimeZoneService } from './time-zones';

/** A filter on a column, named by its header: the shape of `FormatFilter` of the renderer. */
export type FormatFilter =
  | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: string; condition: 'contains' | 'not-contains'; text: string };

/** One named reading of a file: the shape of `FormatStep` of the renderer. */
export type FormatStep = {
  name: string;
  filters: FormatFilter[];
  columns: Record<string, string>;
  fixed: Record<string, string>;
  /** What the step does with the sign of the amount: `AmountSign` of the renderer. */
  sign: 'as-is' | 'absolute' | 'invert' | 'negative' | 'positive' | 'non-negative' | 'non-positive';
  /** The amount of a row includes its commission, taken out on import; absent is false. */
  amount_includes_commission?: boolean;
  /** Who paid that commission; absent is the account of the row. */
  commission_paid_by?: CommissionPayer;
};

/** How the files of one kind of one institution are read: the shape of `StatementFormat` of the renderer. */
export type StatementFormat = {
  name: string;
  institution_id: number;
  /** The id of the account of the file as text, as the account field holds it; none while the rows name theirs. */
  account?: string;
  /** The id of the card of the file as text: a card of its account; none without one. */
  card?: string;
  header: string[];
  steps: FormatStep[];
  /** The zone the files write their dates and times in, a name of the catalog; `UTC` when not given. */
  time_zone?: string;
  /** Which end of the files holds their oldest row; `auto` when not given. */
  row_order?: RowOrder;
};

/** A stored format. */
export type StoredFormat = StatementFormat & {
  id: number;
  time_zone: string;
  row_order: RowOrder;
  last_used_at: number | null;
};

/** A format as the page lists it. */
export type StatementFormatRow = {
  id: number;
  name: string;
  institution_id: number;
  institution: string;
  account_id: number | null;
  /** The name of the account of the file with its last four digits; null without one. */
  account: string | null;
  /** The number of steps. */
  steps: number;
  time_zone: string;
  last_used_at: number | null;
};

/** A format as a formats file holds it: the institution, the accounts, and the card by name. */
type FileFormat = Omit<StatementFormat, 'institution_id' | 'account' | 'card'> & {
  institution: string;
  account?: string;
  card?: string;
};

/** The shape of a formats file: what `toFile` writes. */
const FORMATS_FILE = z.object({
  formats: z.array(
    z.object({
      name: z.string(),
      institution: z.string(),
      account: z.string().optional(),
      card: z.string().optional(),
      header: z.array(z.string()),
      steps: z.array(
        z.object({
          name: z.string(),
          filters: z.array(
            z.union([
              z.object({
                column: z.string(),
                condition: z.enum(['one-of', 'not-one-of']),
                values: z.array(z.string()),
              }),
              z.object({ column: z.string(), condition: z.enum(['contains', 'not-contains']), text: z.string() }),
            ]),
          ),
          columns: z.record(z.string(), z.string()),
          fixed: z.record(z.string(), z.string()),
          sign: z.enum(['as-is', 'absolute', 'invert', 'negative', 'positive', 'non-negative', 'non-positive']),
          amount_includes_commission: z.boolean().optional(),
          commission_paid_by: z.enum(commissionPayers).optional(),
        }),
      ),
      time_zone: z.string().optional(),
      row_order: z.enum(rowOrders).optional(),
    }),
  ),
});

/** What `importFile` stored, or the stored names it would replace. */
export type FormatsImport = { imported: number; replaced: number; existing: string[] };

/** What a formats file does with a name that is stored: asks, or replaces it. */
type StoredNames = 'ask' | 'replace';

export const errorFormatsFile = 'The file is not a file of statement formats';
export const errorInstitutionNotFound = (name: string) => `Institution "${name}" is not found`;
export const errorAccountNotFound = (name: string) => `Account "${name}" is not found`;
export const errorFormatCardNotFound = (name: string) => `Card "${name}" is not found`;
export const errorCardOfFormatAccount = 'Card must belong to the account of the format';

/**
 * An issue of one format of a file, named by its format.
 * @param name - the name of the format.
 * @param message - the issue.
 */
function ofFormat(name: string, message: string): Issue {
  return { field: 'formats', message: `Format "${name}": ${message}` };
}

/**
 * An account as a formats file names it: its name and its shown number, `Main 47••••3344`.
 * @param account - the account.
 */
function accountName(account: Pick<AccountDto, 'name' | 'account_number' | 'iban'>): string {
  return [account.name, shownNumber(account)].filter(Boolean).join(' ');
}

/**
 * An account as a step of a formats file names it: one of the institution of the format as `accountName` does, one of
 * another institution with its institution, `Binance - Main`.
 * @param account - the account.
 * @param institutionId - the institution of the format.
 */
function stepAccountName(account: AccountChoice, institutionId: number): string {
  const name = accountName(account);
  return account.institution_id === institutionId ? name : `${account.institution_name} - ${name}`;
}

/** Formats picked on the page: ids, or the search and the institutions of `list` with the rows left out. */
export type StatementFormatSelection =
  | number[]
  | (Pick<StatementFormatListOptions, 'search' | 'institution_id' | 'sortBy' | 'sortOrder'> & {
      excludeIds?: number[];
    });

/** What `list` takes: search by name, the institutions, sort, and pagination. */
export type StatementFormatListOptions = {
  search?: string;
  institution_id?: number[];
  sortBy?: 'name' | 'last_used_at';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  size?: number;
};

export type StatementFormatDto = InferSelectModel<typeof statementFormats>;
export type StatementFormatInsert = InferInsertModel<typeof statementFormats>;

/**
 * A stored row as the format it holds. A card no longer of the account of the format is left out.
 * @param row - the row of the table.
 * @param cardAccounts - the account of each card, by the id of the card.
 */
function formatOf(row: StatementFormatDto, cardAccounts: Map<number, number>): StoredFormat {
  return {
    id: row.id,
    name: row.name,
    institution_id: row.institution_id,
    ...(row.account_id === null ? {} : { account: String(row.account_id) }),
    ...(row.card_id !== null && cardAccounts.get(row.card_id) === row.account_id ? { card: String(row.card_id) } : {}),
    header: row.header,
    steps: row.steps as FormatStep[],
    time_zone: row.time_zone,
    row_order: row.row_order,
    last_used_at: row.last_used_at,
  };
}

export const errorNameRequired = 'Name is required';
export const errorInstitutionRequired = 'Institution is required';
export const errorNoStep = 'Add at least one step';
export const errorNameTaken = 'A format with this name already exists';

export const errorStepMaps = (step: string, field: string) => `Step "${step}" maps no ${field}`;
export const errorCommissionSign = (step: string) =>
  `Step "${step}": Amount includes commission needs As is, Invert, Only positive, or Non-negative`;

/**
 * The sign rules that remove the minus of money out: a commission this account paid cannot be taken out of their
 * amounts.
 */
const UNSIGNED: FormatStep['sign'][] = ['absolute', 'negative', 'non-positive'];

/** The fields every step gives, with the names the issues use. */
const REQUIRED = [
  ['date', 'date'],
  ['original_amount', 'amount'],
] as const;

/** The fields that name the account of a row: one of them, or the account of the file. */
const ACCOUNT_FIELDS = ['account_id', 'card_number', 'account_number'];

/**
 * The fields a step gives, by a column or by a value set by hand that is not blank.
 * @param step - the step.
 */
function givenFields(step: FormatStep): Set<string> {
  return new Set([
    ...Object.values(step.columns ?? {}),
    ...Object.entries(step.fixed ?? {})
      .filter(([, value]) => value.trim() !== '')
      .map(([key]) => key),
  ]);
}

/** Formats by name, ignoring case, numbers by value. */
const NAME_SORT: SortSpec<StatementFormatDto>[] = [{ column: 'name', order: 'asc', alphanumeric: true }];

/**
 * The rows the search and the institutions of `list` match.
 * @param options - the options of `list`.
 */
function filterOf({
  search,
  institution_id: institutionIds,
}: StatementFormatListOptions): FilterOptions<StatementFormatDto> {
  const term = search?.trim() ?? '';
  return {
    ...(term ? { search: { columns: ['name'], term } } : {}),
    ...(institutionIds?.length ? { oneOf: [{ column: 'institution_id', values: institutionIds }] } : {}),
  };
}

/**
 * Statement formats: how the files of one kind of one institution are read. A format is stored and replaced whole.
 */
export class StatementFormatService {
  constructor(
    private readonly repository: Repository<StatementFormatDto, StatementFormatInsert>,
    private readonly institutions: InstitutionService,
    private readonly accounts: AccountService,
    private readonly cards: CardService,
    private readonly timeZones: TimeZoneService,
    private readonly files: FileService,
    private readonly transact: Transact,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Every format, whole, by name. */
  all(): StoredFormat[] {
    const cardAccounts = this.cardAccounts();
    return this.repository.export({ selection: {}, sort: NAME_SORT }).map((row) => formatOf(row, cardAccounts));
  }

  /**
   * Lists formats with their institution, account, and number of steps.
   * @param options - search by name, the institutions, sort, and pagination.
   */
  list(options: StatementFormatListOptions = {}): ListResult<StatementFormatRow> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? 20);
    const sort: SortSpec<StatementFormatDto>[] = options.sortBy
      ? [
          { column: options.sortBy, order: options.sortOrder ?? 'asc', alphanumeric: options.sortBy === 'name' },
          ...NAME_SORT,
        ]
      : NAME_SORT;
    const result = this.repository.list({ ...filterOf(options), sort, page, size });
    const institutions = this.institutions.labelsBy('name');
    const accounts = new Map(this.accounts.choices().map((account) => [account.id, accountName(account)]));
    return {
      ...result,
      items: result.items.map((row) => ({
        id: row.id,
        name: row.name,
        institution_id: row.institution_id,
        institution: institutions.get(row.institution_id) ?? '',
        account_id: row.account_id,
        account: row.account_id === null ? null : (accounts.get(row.account_id) ?? null),
        steps: row.steps.length,
        time_zone: row.time_zone,
        last_used_at: row.last_used_at,
      })),
    };
  }

  /**
   * A stored format, whole.
   * @param id - the format.
   * @returns the format; none for an unknown id.
   */
  get(id: number): StoredFormat | undefined {
    const [row] = this.repository.find({ id });
    return row ? formatOf(row, this.cardAccounts()) : undefined;
  }

  /**
   * Stores a format.
   * @param format - the format.
   * @returns the stored format, or the issues that refused it.
   */
  create(format: StatementFormat): Result<StoredFormat> {
    const issues = this.issues(format);
    if (issues.length > 0) return { ok: false, issues };
    const { inserted } = this.repository.insert([this.rowOf(format)]);
    return { ok: true, data: formatOf(inserted[0], this.cardAccounts()) };
  }

  /**
   * Replaces a stored format whole; its last use stays.
   * @param id - the format.
   * @param format - the format that replaces it.
   * @returns the stored format, or the issues that refused it.
   */
  update(id: number, format: StatementFormat): Result<StoredFormat> {
    if (!this.get(id)) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const issues = this.issues(format, id);
    if (issues.length > 0) return { ok: false, issues };
    const { last_used_at: lastUsed, ...values } = this.rowOf(format);
    void lastUsed;
    const { updated } = this.repository.update([id], { ...values, origin: 'manual' });
    return { ok: true, data: formatOf(updated[0], this.cardAccounts()) };
  }

  /**
   * Deletes the selected formats.
   * @param selection - ids, or the search and the institutions of `list` with `excludeIds`.
   */
  batchDelete(selection: StatementFormatSelection): Result<BatchDeleteResult<StatementFormatRow>> {
    const { deleted } = this.repository.delete(this.selectionOf(selection));
    return { ok: true, data: { deleted: deleted.length, failed: 0, errors: [] } };
  }

  /**
   * The rows a selection names.
   * @param selection - ids, or the search and the institutions of `list` with `excludeIds`.
   */
  private selectionOf(selection: StatementFormatSelection): Selection<StatementFormatDto> {
    if (Array.isArray(selection)) return selection;
    return { ...filterOf(selection), ...(selection.excludeIds?.length ? { excludeIds: selection.excludeIds } : {}) };
  }

  /**
   * The selected formats as the text of a formats file: JSON, the institution, the accounts, and the card by name.
   * @param selection - ids, or the search and the institutions of `list` with `excludeIds`.
   */
  toFile(selection: StatementFormatSelection = {}): string {
    const institutions = this.institutions.labelsBy('name');
    const accounts = new Map(this.accounts.choices().map((account) => [String(account.id), account]));
    const cards = new Map(this.cards.choices().map((card) => [String(card.id), card.label]));
    const formats: FileFormat[] = this.repository
      .export({ selection: this.selectionOf(selection), sort: NAME_SORT })
      .map((row) => formatOf(row, this.cardAccounts()))
      .map(({ id, last_used_at: lastUsed, institution_id: institutionId, account, card, steps, ...rest }) => {
        void id;
        void lastUsed;
        const fileAccount = account ? accounts.get(account) : undefined;
        const cardLabel = card === undefined ? undefined : cards.get(card);
        return {
          ...rest,
          institution: institutions.get(institutionId) ?? '',
          ...(account ? { account: fileAccount ? accountName(fileAccount) : account } : {}),
          ...(cardLabel === undefined ? {} : { card: cardLabel }),
          steps: steps.map((step) => {
            const { account_id: set, ...others } = step.fixed;
            if (!set) return step;
            // An account deleted after the format was saved is left out: a file never names an account by its id.
            const own = accounts.get(set);
            if (!own) return { ...step, fixed: others };
            return { ...step, fixed: { ...step.fixed, account_id: stepAccountName(own, institutionId) } };
          }),
        };
      });
    return `${JSON.stringify({ formats }, null, 2)}\n`;
  }

  /**
   * Asks where to save, then writes the selected formats as a formats file.
   * @param selection - ids, or the search and the institutions of `list` with `excludeIds`.
   * @returns the path written, `{ saved: false }` when the user canceled, or the write error as an issue.
   */
  exportFile(selection: StatementFormatSelection): Promise<Result<SaveFileResult>> {
    return this.files.saveText(`statement-formats-${localDate(this.now())}.json`, this.toFile(selection));
  }

  /**
   * Stores the formats of a formats file. A name that is stored is replaced only with `replace`; without it such
   * names are answered in `existing` and nothing is stored. A format the editor would refuse refuses the file.
   * @param text - the text of the file.
   * @param options - `replace` to replace the stored formats of the names of the file.
   */
  importFile(text: string, options: { replace?: boolean } = {}): Result<FormatsImport> {
    return this.read(text, options.replace ? 'replace' : 'ask');
  }

  /**
   * Reads a formats file and stores its formats in one transaction.
   * @param text - the text of the file.
   * @param stored - what a name that is stored does.
   */
  private read(text: string, stored: StoredNames): Result<FormatsImport> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, issues: [{ message: errorFormatsFile }] };
    }
    const shaped = FORMATS_FILE.safeParse(parsed);
    if (!shaped.success) return { ok: false, issues: [{ message: errorFormatsFile }] };
    const file = shaped.data.formats;
    const formats: StatementFormat[] = [];
    const issues: Issue[] = [];
    const names = new Set<string>();
    for (const item of file) {
      const read = this.fromFile(item);
      if (!read.ok) {
        issues.push(...read.issues.map((issue) => ofFormat(item.name, issue.message)));
        continue;
      }
      const key = (item.name ?? '').trim().toLowerCase();
      if (names.has(key)) issues.push(ofFormat(item.name, errorNameTaken));
      names.add(key);
      const own = this.issues(read.data, undefined, false);
      issues.push(...own.map((issue) => ofFormat(item.name, issue.message)));
      formats.push(read.data);
    }
    if (issues.length > 0) return { ok: false, issues };
    const byName = new Map(this.repository.find({}).map((row) => [row.name.toLowerCase(), row.id]));
    const storedId = (format: StatementFormat) => byName.get(format.name.trim().toLowerCase());
    const existing = formats.filter((format) => storedId(format) !== undefined).map((format) => format.name.trim());
    if (stored === 'ask' && existing.length > 0) return { ok: true, data: { imported: 0, replaced: 0, existing } };
    return inTransaction(this.transact, () => {
      let imported = 0;
      let replaced = 0;
      for (const format of formats) {
        const id = storedId(format);
        const written = id === undefined ? this.create(format) : this.update(id, format);
        if (!written.ok) return written;
        if (id === undefined) imported += 1;
        else replaced += 1;
      }
      return { ok: true, data: { imported, replaced, existing: [] } };
    });
  }

  /**
   * A format of a formats file with the ids of its institution and its accounts.
   * @param item - the format as the file holds it.
   * @returns the format, or the institution or the account the database lacks.
   */
  private fromFile(item: FileFormat): Result<StatementFormat> {
    const { institution: institutionName, account: accountText, card: cardText, steps, ...rest } = item;
    const institution = this.institutions
      .choices()
      .find((choice) => choice.name.trim().toLowerCase() === (institutionName ?? '').trim().toLowerCase());
    if (!institution) return { ok: false, issues: [{ message: errorInstitutionNotFound(institutionName ?? '') }] };
    const accounts = this.accounts.choices();
    const own = accounts.filter((account) => account.institution_id === institution.id);
    const others = accounts.filter(
      (account) => account.institution_id !== institution.id && takesOtherSide(account.institution_kind),
    );
    /** The accounts a name of the file reads as. */
    const named = (from: AccountChoice[], name: string) =>
      from.filter((account) => stepAccountName(account, institution.id).toLowerCase() === name.trim().toLowerCase());
    /** The id of the one account a name reads as; none for a name of no account or of several. */
    const idOf = (found: AccountChoice[]) => (found.length === 1 ? String(found[0].id) : undefined);
    const accountId = (name: string) => idOf(named(own, name));
    /** The account a step sets: one of the institution, else the other side of its rows. */
    const stepAccountId = (name: string) => {
      const ofInstitution = named(own, name);
      return idOf(ofInstitution.length > 0 ? ofInstitution : named(others, name));
    };
    const missing =
      accountText && accountId(accountText) === undefined
        ? accountText
        : (steps ?? [])
            .map((step) => step.fixed?.account_id ?? '')
            .find((name) => name && stepAccountId(name) === undefined);
    if (missing) return { ok: false, issues: [{ message: errorAccountNotFound(missing) }] };
    // The card is one of the account of the format, by its name, currency, and last four digits.
    const account = accountText ? accountId(accountText) : undefined;
    const card = cardText
      ? this.cards
          .choices()
          .find(
            (each) => String(each.account_id) === account && each.label.toLowerCase() === cardText.trim().toLowerCase(),
          )
      : undefined;
    if (cardText && !card) return { ok: false, issues: [{ message: errorFormatCardNotFound(cardText) }] };
    return {
      ok: true,
      data: {
        ...rest,
        institution_id: institution.id,
        ...(account ? { account } : {}),
        ...(card ? { card: String(card.id) } : {}),
        steps: (steps ?? []).map((step) =>
          step.fixed?.account_id
            ? { ...step, fixed: { ...step.fixed, account_id: stepAccountId(step.fixed.account_id) as string } }
            : step,
        ),
      },
    };
  }

  /** The account of each card, by the id of the card. */
  private cardAccounts(): Map<number, number> {
    return new Map(this.cards.choices().map((card) => [card.id, card.account_id]));
  }

  /**
   * Sets the last use of a format to now: a statement was imported by it.
   * @param id - the format.
   */
  markUsed(id: number): void {
    this.repository.update([id], { last_used_at: Math.floor(this.now().getTime() / 1000) });
  }

  /**
   * Why a format cannot be stored.
   * @param format - the format.
   * @param id - the stored format it replaces, which does not take its own name.
   */
  private issues(format: StatementFormat, id?: number, nameTaken = true): Issue[] {
    const name = (format.name ?? '').trim().toLowerCase();
    if (!name) return [{ field: 'name', message: errorNameRequired }];
    if (format.institution_id === undefined || format.institution_id === null)
      return [{ field: 'institution_id', message: errorInstitutionRequired }];
    if (!format.steps?.length) return [{ field: 'steps', message: errorNoStep }];
    if (!this.institutions.get(format.institution_id))
      return [{ field: 'institution_id', message: errorNotFound(format.institution_id) }];
    if (format.time_zone !== undefined && !this.timeZones.has(format.time_zone))
      return [{ field: 'time_zone', message: errorTimeZone }];
    if (format.row_order !== undefined && !rowOrders.includes(format.row_order))
      return [{ field: 'row_order', message: errorRowOrder }];
    if (format.account) {
      const account = this.accounts.get(Number(format.account));
      if (!account) return [{ field: 'account', message: errorNotFound(Number(format.account)) }];
      if (account.institution_id !== format.institution_id)
        return [{ field: 'account', message: errorAccountOfInstitution }];
    }
    if (format.card) {
      const card = this.cards.get(Number(format.card));
      if (!card) return [{ field: 'card', message: errorNotFound(Number(format.card)) }];
      if (!format.account || String(card.account_id) !== format.account)
        return [{ field: 'card', message: errorCardOfFormatAccount }];
    }
    // The account a step sets is one of the institution, or holds the other side of its rows.
    const accountIssues = format.steps.flatMap((step) => {
      const set = step.fixed.account_id?.trim();
      if (!set) return [];
      const account = this.accounts.get(Number(set));
      if (account?.institution_id === format.institution_id) return [];
      if (account && takesOtherSide(this.institutions.get(account.institution_id)?.kind)) return [];
      const message = account ? errorStepAccount : errorNotFound(Number(set));
      return [{ field: 'steps', message: `Step "${step.name}": ${message}` }];
    });
    if (accountIssues.length > 0) return accountIssues;
    const stepIssues = format.steps.flatMap((step) => {
      const given = givenFields(step);
      const missing: string[] = REQUIRED.filter(([key]) => !given.has(key)).map(([, label]) => label);
      if (!format.account && !ACCOUNT_FIELDS.some((key) => given.has(key))) missing.push('account');
      // The commission taken out of the amount is one the step gives.
      if (step.amount_includes_commission && !given.has('bank_commission_amount')) missing.push('commission');
      return missing.map((label) => ({ field: 'steps', message: errorStepMaps(step.name, label) }));
    });
    if (stepIssues.length > 0) return stepIssues;
    const payerIssues = format.steps
      .filter((step) => step.commission_paid_by !== undefined && !commissionPayers.includes(step.commission_paid_by))
      .map((step) => ({ field: 'steps', message: errorCommissionPayer(step.name) }));
    if (payerIssues.length > 0) return payerIssues;
    const signIssues = format.steps
      .filter(
        (step) =>
          step.amount_includes_commission && step.commission_paid_by !== 'other-side' && UNSIGNED.includes(step.sign),
      )
      .map((step) => ({ field: 'steps', message: errorCommissionSign(step.name) }));
    if (signIssues.length > 0) return signIssues;
    const taken = nameTaken && this.repository.find({}).some((row) => row.id !== id && row.name.toLowerCase() === name);
    if (taken) return [{ field: 'name', message: errorNameTaken }];
    return [];
  }

  /**
   * The row of the table a format is stored as.
   * @param format - the format.
   */
  private rowOf(format: StatementFormat): StatementFormatInsert {
    return {
      name: format.name.trim(),
      institution_id: format.institution_id,
      account_id: format.account ? Number(format.account) : null,
      card_id: format.card ? Number(format.card) : null,
      header: format.header,
      // A step keeps the flag only when it is set, and who paid the commission only with it and when it is the other
      // side: absent is false, and this account.
      steps: format.steps.map(({ amount_includes_commission: included, commission_paid_by: payer, ...rest }) =>
        included
          ? {
              ...rest,
              amount_includes_commission: true,
              ...(payer === 'other-side' ? { commission_paid_by: payer } : {}),
            }
          : rest,
      ),
      time_zone: format.time_zone ?? UTC,
      row_order: format.row_order ?? 'auto',
      last_used_at: null,
    };
  }
}
