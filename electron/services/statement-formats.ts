import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { rowOrders } from '@db';
import type { FilterOptions, ListResult, Repository, RowOrder, Selection, SortSpec, statementFormats } from '@db';
import { errorNotFound, errorRowOrder, inTransaction, localDate } from './core';
import type { BatchDeleteResult, Issue, Result, Transact } from './core';
import type { FileService, SaveFileResult } from './files';
import type { SkippedItem, VersionStore } from './versions';
import type { AccountChoice, AccountDto } from './accounts';
import { shownNumber } from './accounts';
import {
  CALCULATED_FIELDS,
  commissionPayers,
  errorAccountOfInstitution,
  errorCommissionPayer,
  isCalculatedField,
} from './transactions';
import type { CommissionPayer } from './transactions';
import { errorStepAccount, takesOtherSide } from './institutions';
import type { InstitutionService } from './institutions';
import type { AccountService } from './accounts';
import type { CardService } from './cards';
import { UTC, errorTimeZone } from './time-zones';
import type { TimeZoneService } from './time-zones';

export type FormatFilter =
  | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: string; condition: 'contains' | 'not-contains'; text: string };

export type FormatCalculation = { multiply: string[]; divide?: string[] };

export type FormatStep = {
  name: string;
  filters: FormatFilter[];
  columns: Record<string, string>;
  fixed: Record<string, string>;
  sign: 'as-is' | 'absolute' | 'invert' | 'negative' | 'positive' | 'non-negative' | 'non-positive';
  calculated?: Partial<Record<string, FormatCalculation>>;
  amount_includes_commission?: boolean;
  commission_paid_by?: CommissionPayer;
};

export type StatementFormat = {
  name: string;
  institution_id: number;
  account?: string;
  card?: string;
  header: string[];
  steps: FormatStep[];
  time_zone?: string;
  row_order?: RowOrder;
};

export type StoredFormat = StatementFormat & {
  id: number;
  time_zone: string;
  row_order: RowOrder;
  last_used_at: number | null;
};

export type StatementFormatRow = {
  id: number;
  name: string;
  institution_id: number;
  institution: string;
  account_id: number | null;
  account: string | null;
  steps: number;
  time_zone: string;
  last_used_at: number | null;
};

type FileFormat = Omit<StatementFormat, 'institution_id' | 'account' | 'card'> & {
  institution: string;
  account?: string;
  card?: string;
};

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
          calculated: z
            .record(z.string(), z.object({ multiply: z.array(z.string()), divide: z.array(z.string()).optional() }))
            .optional(),
          amount_includes_commission: z.boolean().optional(),
          commission_paid_by: z.enum(commissionPayers).optional(),
        }),
      ),
      time_zone: z.string().optional(),
      row_order: z.enum(rowOrders).optional(),
    }),
  ),
});

export type FormatsImport = { imported: number; replaced: number; existing: string[] };

type StoredNames = 'ask' | 'replace';

export const errorFormatsFile = 'The file is not a file of statement formats';
export const errorInstitutionNotFound = (name: string) => `Institution "${name}" is not found`;
export const errorAccountNotFound = (name: string) => `Account "${name}" is not found`;
export const errorFormatCardNotFound = (name: string) => `Card "${name}" is not found`;
export const errorCardOfFormatAccount = 'Card must belong to the account of the format';

function ofFormat(name: string, message: string): Issue {
  return { field: 'formats', message: `Format "${name}": ${message}` };
}

function accountName(account: Pick<AccountDto, 'name' | 'account_number' | 'iban'>): string {
  return [account.name, shownNumber(account)].filter(Boolean).join(' ');
}

function stepAccountName(account: AccountChoice, institutionId: number): string {
  const name = accountName(account);
  return account.institution_id === institutionId ? name : `${account.institution_name} - ${name}`;
}

export type StatementFormatSelection =
  | number[]
  | (Pick<StatementFormatListOptions, 'search' | 'institution_id' | 'sortBy' | 'sortOrder'> & {
      excludeIds?: number[];
    });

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

function formatOf(row: StatementFormatDto, cardAccounts: Map<number, number>): StoredFormat {
  const cardStillOfFormatAccount = row.card_id !== null && cardAccounts.get(row.card_id) === row.account_id;
  return {
    id: row.id,
    name: row.name,
    institution_id: row.institution_id,
    ...(row.account_id === null ? {} : { account: String(row.account_id) }),
    ...(cardStillOfFormatAccount ? { card: String(row.card_id) } : {}),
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

export const errorCalculatedField = (step: string, field: string) =>
  `Step "${step}": ${field} is not a number, so it cannot be calculated`;
export const errorCalculatedColumns = (step: string) => `Step "${step}": a calculated field needs a column to multiply`;
export const errorCalculatedTwice = (step: string, field: string) =>
  `Step "${step}": ${field} is both calculated and mapped`;

const SIGNS_DROPPING_MINUS_OF_MONEY_OUT: FormatStep['sign'][] = ['absolute', 'negative', 'non-positive'];

const REQUIRED_FIELD_LABELS = [
  ['date', 'date'],
  ['original_amount', 'amount'],
] as const;

const ACCOUNT_FIELDS = ['account_id', 'card_number', 'account_number'];

function mappedOrSetFields(step: FormatStep): Set<string> {
  return new Set([
    ...Object.values(step.columns ?? {}),
    ...Object.entries(step.fixed ?? {})
      .filter(([, value]) => value.trim() !== '')
      .map(([key]) => key),
  ]);
}

function givenFields(step: FormatStep): Set<string> {
  return new Set([...mappedOrSetFields(step), ...Object.keys(step.calculated ?? {})]);
}

function calculationIssue(step: FormatStep): string | undefined {
  const mapped = mappedOrSetFields(step);
  for (const [key, calculation] of Object.entries(step.calculated ?? {})) {
    if (!isCalculatedField(key)) return errorCalculatedField(step.name, key);
    if (!calculation?.multiply.length) return errorCalculatedColumns(step.name);
    if (mapped.has(key)) return errorCalculatedTwice(step.name, CALCULATED_FIELDS[key]);
  }
  return undefined;
}

function withoutDefaults({ calculated, ...step }: FormatStep): FormatStep {
  const anyCalculated = calculated !== undefined && Object.keys(calculated).length > 0;
  return withoutDefaultCommissionFlags({ ...step, ...(anyCalculated ? { calculated } : {}) });
}

function withoutDefaultCommissionFlags({
  amount_includes_commission: included,
  commission_paid_by: payer,
  ...rest
}: FormatStep): FormatStep {
  if (!included) return rest;
  return {
    ...rest,
    amount_includes_commission: true,
    ...(payer === 'other-side' ? { commission_paid_by: payer } : {}),
  };
}

const NAME_SORT: SortSpec<StatementFormatDto>[] = [{ column: 'name', order: 'asc', alphanumeric: true }];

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

const DEFAULT_PAGE_SIZE = 20;

export class StatementFormatService {
  constructor(
    private readonly repository: Repository<StatementFormatDto, StatementFormatInsert>,
    private readonly institutions: InstitutionService,
    private readonly accounts: AccountService,
    private readonly cards: CardService,
    private readonly timeZones: TimeZoneService,
    private readonly files: FileService,
    private readonly transact: Transact,
    private readonly versions: VersionStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  all(): StoredFormat[] {
    const cardAccounts = this.cardAccounts();
    return this.repository.export({ selection: {}, sort: NAME_SORT }).map((row) => formatOf(row, cardAccounts));
  }

  list(options: StatementFormatListOptions = {}): ListResult<StatementFormatRow> {
    const page = Math.max(1, options.page ?? 1);
    const size = Math.max(1, options.size ?? DEFAULT_PAGE_SIZE);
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

  get(id: number): StoredFormat | undefined {
    const [row] = this.repository.find({ id });
    return row ? formatOf(row, this.cardAccounts()) : undefined;
  }

  create(format: StatementFormat): Result<StoredFormat> {
    const issues = this.issues(format);
    if (issues.length > 0) return { ok: false, issues };
    const { inserted } = this.repository.insert([this.rowOf(format)]);
    return { ok: true, data: formatOf(inserted[0], this.cardAccounts()) };
  }

  update(id: number, format: StatementFormat): Result<StoredFormat> {
    if (!this.get(id)) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    const issues = this.issues(format, id);
    if (issues.length > 0) return { ok: false, issues };
    const { last_used_at: lastUsed, ...values } = this.rowOf(format);
    void lastUsed;
    const { updated } = this.repository.update([id], { ...values, origin: 'manual' });
    return { ok: true, data: formatOf(updated[0], this.cardAccounts()) };
  }

  batchDelete(selection: StatementFormatSelection): Result<BatchDeleteResult<StatementFormatRow>> {
    const { deleted } = this.repository.delete(this.selectionOf(selection));
    return { ok: true, data: { deleted: deleted.length, failed: 0, errors: [] } };
  }

  private selectionOf(selection: StatementFormatSelection): Selection<StatementFormatDto> {
    if (Array.isArray(selection)) return selection;
    return { ...filterOf(selection), ...(selection.excludeIds?.length ? { excludeIds: selection.excludeIds } : {}) };
  }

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
            const stepAccount = accounts.get(set);
            const deletedSinceSaved = !stepAccount;
            if (deletedSinceSaved) return { ...step, fixed: others };
            return { ...step, fixed: { ...step.fixed, account_id: stepAccountName(stepAccount, institutionId) } };
          }),
        };
      });
    return `${JSON.stringify({ formats }, null, 2)}\n`;
  }

  exportFile(selection: StatementFormatSelection): Promise<Result<SaveFileResult>> {
    return this.files.saveText(`statement-formats-${localDate(this.now())}.json`, this.toFile(selection));
  }

  importFile(text: string, options: { replace?: boolean } = {}): Result<FormatsImport> {
    return this.read(text, options.replace ? 'replace' : 'ask');
  }

  replaceAll(text: string): Result<{ items: number; failed: SkippedItem[] }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, issues: [{ message: errorFormatsFile }] };
    }
    const shaped = FORMATS_FILE.safeParse(parsed);
    if (!shaped.success) return { ok: false, issues: [{ message: errorFormatsFile }] };
    const file = shaped.data.formats;
    const keyOf = (name: string | undefined) => (name ?? '').trim().toLowerCase();
    const kept = new Set(file.map((item) => keyOf(item.name)));
    return inTransaction(this.transact, () => {
      const gone = this.repository
        .find({})
        .filter((row) => !kept.has(keyOf(row.name)))
        .map((row) => row.id);
      if (gone.length > 0) this.repository.delete(gone);
      const byName = new Map(this.repository.find({}).map((row) => [keyOf(row.name), row.id]));
      const failed: SkippedItem[] = [];
      for (const item of file) {
        const read = this.fromFile(item);
        const id = byName.get(keyOf(item.name));
        const written = !read.ok ? read : id === undefined ? this.create(read.data) : this.update(id, read.data);
        if (!written.ok) failed.push({ name: (item.name ?? '').trim(), message: written.issues[0].message });
      }
      return { ok: true, data: { items: this.repository.find({}).length, failed } };
    });
  }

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
      const own = this.issues(read.data, undefined, { checkNameTaken: false });
      issues.push(...own.map((issue) => ofFormat(item.name, issue.message)));
      formats.push(read.data);
    }
    if (issues.length > 0) return { ok: false, issues };
    const byName = new Map(this.repository.find({}).map((row) => [row.name.toLowerCase(), row.id]));
    const storedId = (format: StatementFormat) => byName.get(format.name.trim().toLowerCase());
    const existing = formats.filter((format) => storedId(format) !== undefined).map((format) => format.name.trim());
    if (stored === 'ask' && existing.length > 0) return { ok: true, data: { imported: 0, replaced: 0, existing } };
    return inTransaction(this.transact, () => {
      if (formats.length > 0) this.versions.take('statement_formats', this.toFile(), 'edits');
      let imported = 0;
      let replaced = 0;
      for (const format of formats) {
        const id = storedId(format);
        const written = id === undefined ? this.create(format) : this.update(id, format);
        if (!written.ok) return written;
        if (id === undefined) imported += 1;
        else replaced += 1;
      }
      if (formats.length > 0) this.versions.take('statement_formats', this.toFile(), 'import');
      return { ok: true, data: { imported, replaced, existing: [] } };
    });
  }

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
    const accountsNamed = (from: AccountChoice[], name: string) =>
      from.filter((account) => stepAccountName(account, institution.id).toLowerCase() === name.trim().toLowerCase());
    const idOfOnlyOne = (found: AccountChoice[]) => (found.length === 1 ? String(found[0].id) : undefined);
    const accountId = (name: string) => idOfOnlyOne(accountsNamed(own, name));
    const ownFirstThenOtherSideAccountId = (name: string) => {
      const ofInstitution = accountsNamed(own, name);
      return idOfOnlyOne(ofInstitution.length > 0 ? ofInstitution : accountsNamed(others, name));
    };
    const missing =
      accountText && accountId(accountText) === undefined
        ? accountText
        : (steps ?? [])
            .map((step) => step.fixed?.account_id ?? '')
            .find((name) => name && ownFirstThenOtherSideAccountId(name) === undefined);
    if (missing) return { ok: false, issues: [{ message: errorAccountNotFound(missing) }] };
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
            ? {
                ...step,
                fixed: { ...step.fixed, account_id: ownFirstThenOtherSideAccountId(step.fixed.account_id) as string },
              }
            : step,
        ),
      },
    };
  }

  private cardAccounts(): Map<number, number> {
    return new Map(this.cards.choices().map((card) => [card.id, card.account_id]));
  }

  markUsed(id: number): void {
    this.repository.update([id], { last_used_at: Math.floor(this.now().getTime() / 1000) });
  }

  private issues(format: StatementFormat, replacedId?: number, { checkNameTaken = true } = {}): Issue[] {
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
    const calculationIssues = format.steps.flatMap((step) => {
      const message = calculationIssue(step);
      return message ? [{ field: 'steps', message }] : [];
    });
    if (calculationIssues.length > 0) return calculationIssues;
    const stepIssues = format.steps.flatMap((step) => {
      const given = givenFields(step);
      const missing: string[] = REQUIRED_FIELD_LABELS.filter(([key]) => !given.has(key)).map(([, label]) => label);
      if (!format.account && !ACCOUNT_FIELDS.some((key) => given.has(key))) missing.push('account');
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
          step.amount_includes_commission &&
          step.commission_paid_by !== 'other-side' &&
          SIGNS_DROPPING_MINUS_OF_MONEY_OUT.includes(step.sign),
      )
      .map((step) => ({ field: 'steps', message: errorCommissionSign(step.name) }));
    if (signIssues.length > 0) return signIssues;
    const taken =
      checkNameTaken &&
      this.repository.find({}).some((row) => row.id !== replacedId && row.name.toLowerCase() === name);
    if (taken) return [{ field: 'name', message: errorNameTaken }];
    return [];
  }

  private rowOf(format: StatementFormat): StatementFormatInsert {
    return {
      name: format.name.trim(),
      institution_id: format.institution_id,
      account_id: format.account ? Number(format.account) : null,
      card_id: format.card ? Number(format.card) : null,
      header: format.header,
      steps: format.steps.map(withoutDefaults),
      time_zone: format.time_zone ?? UTC,
      row_order: format.row_order ?? 'auto',
      last_used_at: null,
    };
  }
}
